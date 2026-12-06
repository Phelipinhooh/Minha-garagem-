#!/usr/bin/env node
/**
 * E2E web da Etapa 3 (Auth e perfil): build de produção apontando para o
 * Supabase LOCAL, navegado com Chromium (Playwright).
 *
 * - URL e chave anon vêm de `supabase status` em tempo de execução (padrões
 *   públicos do ambiente local); nada é gravado em arquivo versionado.
 * - O build vai para dist-e2e/ (ignorado pelo git).
 * - Código de recuperação lido no mailpit local. Só usuários @example.test.
 *
 * Uso: npm run test:web-auth   (com `npm run db:start` já de pé)
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { serveDist } from './serve-dist.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const { createClient } = require('@supabase/supabase-js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const stack = JSON.parse(raw.slice(raw.indexOf('{')));
const MAIL = stack.MAILPIT_URL ?? stack.INBUCKET_URL ?? 'http://127.0.0.1:54324';
for (const url of [stack.API_URL, MAIL]) {
  const host = new URL(url).hostname;
  if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`Só roda no Supabase local (recebido: ${host}).`);
}

const outDir = path.join(root, 'dist-e2e');
if (!process.argv.includes('--no-build')) {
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

const admin = createClient(stack.API_URL, stack.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const server = await serveDist(outDir);
const base = `http://127.0.0.1:${server.address().port}`;
const runId = `${Date.now()}`;
const user = { name: 'Pessoa Fictícia E2E', email: `e2e-${runId}@example.test`, password: `Senha-ficticia-${runId}` };

async function latestCode(to, after) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=5`)).json();
    const fresh = list.messages.find((m) => new Date(m.Created).getTime() >= after - 1000);
    if (fresh) {
      const msg = await (await fetch(`${MAIL}/api/v1/message/${fresh.ID}`)).json();
      const code = /\b(\d{6})\b/.exec(msg.Text || msg.HTML)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Nenhum código recebido para ${to}`);
}

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [];
const external = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(String(e)));
page.on('request', (r) => {
  const u = r.url();
  if (!u.startsWith(base) && !u.startsWith(stack.API_URL) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u);
});

const tab = (name) => page.getByRole('tab', { name: new RegExp(name) });
const fill = (testId, value) => page.getByTestId(testId).fill(value);
async function signOutFromProfile() {
  await tab('Perfil').click();
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await page.waitForURL('**/login');
}
async function login(email, password) {
  await fill('login-email', email);
  await fill('login-password', password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

const steps = [
  ['Termos e Privacidade abrem sem login, com o selo de rascunho', async () => {
    await page.goto(base + '/legal/terms');
    await page.getByText('Termos de Uso do Minha Garagem').waitFor();
    await page.getByText('Rascunho v1 — sujeito a revisão jurídica.').waitFor();
    await page.goto(base + '/legal/privacy');
    await page.getByText('Política de Privacidade do Minha Garagem').waitFor();
  }],
  ['cadastro exige os aceites e leva à Garagem', async () => {
    await page.goto(base + '/');
    await page.waitForURL('**/login');
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await page.waitForURL('**/signup');
    await fill('signup-name', user.name);
    await fill('signup-email', user.email);
    await fill('signup-password', user.password);
    await fill('signup-confirm', user.password);
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await page.getByText('É preciso aceitar os Termos de Uso.').waitFor();
    for (const id of ['signup-terms', 'signup-privacy']) {
      const box = page.getByTestId(id);
      assert.equal(await box.getAttribute('aria-checked'), 'false', `${id} não pode vir marcado`);
      await box.click();
    }
    assert.equal(await page.getByTestId('signup-marketing').getAttribute('aria-checked'), 'false');
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await page.waitForURL('**/garage');
    await page.getByText('Sua garagem está vazia').waitFor();
  }],
  ['recarregar a página mantém a sessão (PWA)', async () => {
    await page.reload();
    await page.waitForURL('**/garage');
    await page.getByText('Sua garagem está vazia').waitFor();
  }],
  ['perfil mostra nome, e-mail e data; edita o nome', async () => {
    await tab('Perfil').click();
    await page.getByText(user.name).waitFor();
    await page.getByText(user.email).waitFor();
    await page.getByText('Data de cadastro').waitFor();
    await page.getByText(user.name).click();
    await fill('profile-name', 'Nome Corrigido E2E');
    await page.getByRole('button', { name: 'Salvar nome' }).click();
    await page.getByText('Nome atualizado.').waitFor();
    await page.getByText('Nome Corrigido E2E').waitFor();
  }],
  ['consentimentos: estado atual e marketing revogável', async () => {
    await page.getByRole('button', { name: /^Consentimentos/ }).click();
    await page.waitForURL('**/profile/consents');
    await page.getByText(/Aceito \(v1\) em/).first().waitFor();
    await page.getByTestId('consents-marketing').click();
    await page.getByText(/Comunicações de marketing \(v1\): aceito/).waitFor();
    await page.goBack();
  }],
  ['exportar meus dados gera o JSON no aparelho', async () => {
    await page.getByRole('button', { name: /^Meus dados e privacidade/ }).click();
    await page.waitForURL('**/profile/privacy');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar meus dados' }).click();
    const file = await (await download).path();
    const json = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(json.format, 'minha-garagem-export');
    assert.equal(json.data.profile[0].email, user.email);
    assert.ok(json.counts.consents >= 4);
    await page.getByText(/Arquivo gerado/).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Excluir minha conta' }).isDisabled(), true);
    await page.goBack();
  }],
  ['sair e entrar de novo', async () => {
    await signOutFromProfile();
    await login(user.email, 'senha-errada');
    await page.getByText('E-mail ou senha incorretos.').waitFor();
    await login(user.email, user.password);
    await page.waitForURL('**/garage');
    await signOutFromProfile();
  }],
  ['esqueci a senha: código do e-mail, nova senha e Garagem', async () => {
    await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
    await page.waitForURL('**/forgot-password');
    await fill('forgot-email', user.email);
    const sentAt = Date.now();
    await page.getByRole('button', { name: 'Enviar código' }).click();
    await page.waitForURL('**/reset-password**');
    const code = await latestCode(user.email, sentAt);
    user.password = `Nova-${user.password}`;
    await fill('reset-code', code);
    await fill('reset-password', user.password);
    await fill('reset-confirm', user.password);
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await page.waitForURL('**/garage');
    await signOutFromProfile();
    await login(user.email, user.password);
    await page.waitForURL('**/garage');
    await signOutFromProfile();
  }],
  ['portão de consentimento para conta sem aceite', async () => {
    const email = `e2e-gate-${runId}@example.test`;
    const { error } = await admin.auth.admin.createUser({ email, password: user.password, email_confirm: true });
    assert.equal(error, null);
    await login(email, user.password);
    await page.waitForURL('**/consent-update');
    await page.getByRole('button', { name: 'Aceitar e continuar' }).click();
    await page.getByText('É preciso aceitar a Política de Privacidade.').waitFor();
    await page.getByTestId('consent-update-terms').click();
    await page.getByTestId('consent-update-privacy').click();
    await page.getByRole('button', { name: 'Aceitar e continuar' }).click();
    await page.waitForURL('**/garage');
    await signOutFromProfile();
  }],
];

let failed = 0;
try {
  for (const [name, fn] of steps) {
    try {
      await fn();
      console.log(`✔ ${name}`);
    } catch (e) {
      failed++;
      console.log(`✘ ${name}\n    ${e instanceof Error ? e.message.split('\n')[0] : e}`);
      await page.screenshot({ path: path.join(outDir, `falha-${failed}.png`) }).catch(() => undefined);
      break; // os passos dependem uns dos outros
    }
  }
  // Senha errada gera 400 esperado no console do navegador; o resto é falha.
  const relevant = consoleErrors.filter((e) => !/favicon/i.test(e) && !/status of 400/.test(e));
  if (relevant.length) {
    failed++;
    console.log('Erros no console (inclui violações de CSP):\n  ' + relevant.join('\n  '));
  }
  if (external.length) {
    failed++;
    console.log('Requisições externas inesperadas:\n  ' + external.join('\n  '));
  }
  console.log(failed ? `\n${failed} falha(s)` : '\nTodos os testes E2E de Auth e perfil passaram.');
  process.exitCode = failed ? 1 : 0;
} finally {
  await browser.close();
  server.close();
}
