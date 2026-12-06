/**
 * Utilitários dos E2E web contra o Supabase LOCAL: leitura das chaves locais
 * (padrões públicos do CLI, em tempo de execução), build de produção em
 * dist-e2e/, navegador com coleta de erros e de requisições externas, e
 * leitura de códigos no mailpit. Recusa qualquer host que não seja local.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { serveDist } from './serve-dist.mjs';

const require = createRequire(import.meta.url);
export const { chromium, devices } = require('playwright');
export const { createClient } = require('@supabase/supabase-js');

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const outDir = path.join(root, 'dist-e2e');

export function readLocalStack() {
  const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const stack = JSON.parse(raw.slice(raw.indexOf('{')));
  stack.MAIL = stack.MAILPIT_URL ?? stack.INBUCKET_URL ?? 'http://127.0.0.1:54324';
  for (const url of [stack.API_URL, stack.MAIL]) {
    const host = new URL(url).hostname;
    if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`Só roda no Supabase local (recebido: ${host}).`);
  }
  return stack;
}

/** Build web de produção apontando para o Supabase local (pulado com --no-build). */
export function buildForLocal(stack) {
  if (process.argv.includes('--no-build')) return;
  console.log('Gerando build web de produção apontando para o Supabase local…');
  const build = spawnSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', 'dist-e2e', '--clear'], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      EXPO_OFFLINE: '1',
      EXPO_PUBLIC_APP_ENV: 'staging',
      EXPO_PUBLIC_SUPABASE_URL: stack.API_URL,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: stack.ANON_KEY,
    },
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

export function adminClient(stack) {
  return createClient(stack.API_URL, stack.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Servidor do build + Chromium (perfil iPhone) com coleta de erros e requisições externas. */
export async function openBrowser(stack) {
  const server = await serveDist(outDir);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage();
  const consoleErrors = [];
  const external = [];
  const failedResponses = [];
  page.on('response', (r) => r.status() >= 400 && failedResponses.push(`${r.status()} ${r.request().method()} ${r.url()}`));
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(base) && !u.startsWith(stack.API_URL) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u);
  });
  return {
    base,
    page,
    consoleErrors,
    external,
    failedResponses,
    async close() {
      await browser.close();
      server.close();
    },
  };
}

/** Código de 6 dígitos do e-mail mais recente para o endereço (mailpit local). */
export async function latestCode(stack, to, after) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${stack.MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=5`)).json();
    const fresh = list.messages.find((m) => new Date(m.Created).getTime() >= after - 1000);
    if (fresh) {
      const msg = await (await fetch(`${stack.MAIL}/api/v1/message/${fresh.ID}`)).json();
      const code = /\b(\d{6})\b/.exec(msg.Text || msg.HTML)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Nenhum código recebido para ${to}`);
}

/**
 * Roda os passos em ordem (param no primeiro erro, com captura de tela) e
 * falha também com erros no console (inclui CSP) ou requisições externas.
 * `ignoreConsole` filtra erros esperados (ex.: 400 de senha errada).
 */
export async function runSteps(session, steps, { title, ignoreConsole = [] }) {
  let failed = 0;
  try {
    for (const [name, fn] of steps) {
      try {
        await fn();
        console.log(`✔ ${name}`);
      } catch (e) {
        failed++;
        console.log(`✘ ${name}\n    ${e instanceof Error ? e.message.split('\n').slice(0, 4).join('\n    ') : e}`);
        await session.page.screenshot({ path: path.join(outDir, `falha-${failed}.png`) }).catch(() => undefined);
        break; // os passos dependem uns dos outros
      }
    }
    const relevant = session.consoleErrors.filter((e) => !/favicon/i.test(e) && !ignoreConsole.some((re) => re.test(e)));
    if (relevant.length) {
      failed++;
      console.log('Erros no console (inclui violações de CSP):\n  ' + relevant.join('\n  '));
      if (session.failedResponses.length) console.log('Respostas com erro:\n  ' + session.failedResponses.join('\n  '));
    }
    if (session.external.length) {
      failed++;
      console.log('Requisições externas inesperadas:\n  ' + session.external.join('\n  '));
    }
    console.log(failed ? `\n${failed} falha(s)` : `\n${title}`);
    process.exitCode = failed ? 1 : 0;
  } finally {
    await session.close();
  }
}
