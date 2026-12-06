#!/usr/bin/env node
/**
 * Teste de fumaça do build web/PWA (Etapa 1), com Chromium via Playwright:
 * rotas, manifest, meta tags Apple, navegação em pré-visualização e spike de
 * OCR local (Tesseract.js) com notas FICTÍCIAS.
 *
 * Uso: npm run build:web && node tests/e2e/web-smoke.mjs
 * Contra um deploy já publicado (sem servidor local):
 *   SMOKE_BASE_URL=https://minha-garagem.expo.app node tests/e2e/web-smoke.mjs
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { serveDist } from './serve-dist.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const remoteBase = process.env.SMOKE_BASE_URL?.replace(/\/+$/, '');
const server = remoteBase ? null : await serveDist(path.join(root, 'dist'));
const base = remoteBase ?? `http://127.0.0.1:${server.address().port}`;

const results = [];
const check = (name, fn) => results.push({ name, fn });

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
const page = await context.newPage();
// Registra TODAS as requisições da sessão para provar que nada sai do site.
const allRequests = [];
page.on('request', (r) => allRequests.push(r.url()));
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(String(e)));

try {
  check('raiz redireciona para /login sem sessão', async () => {
    await page.goto(base + '/');
    await page.waitForURL('**/login');
    await page.getByText('Minha Garagem').first().waitFor();
  });

  check('meta tags PWA/Apple e manifest válidos', async () => {
    const head = await page.evaluate(() => ({
      manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
      touchIcon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
      capable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.getAttribute('content'),
      viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content'),
      csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content'),
      lang: document.documentElement.lang,
    }));
    assert.equal(head.manifest, '/manifest.webmanifest');
    assert.equal(head.touchIcon, '/icons/apple-touch-icon.png');
    assert.equal(head.capable, 'yes');
    assert.match(head.viewport ?? '', /viewport-fit=cover/);
    assert.ok(head.csp, 'CSP ausente');
    assert.equal(head.lang, 'pt-BR');
    // fetch dentro da página: mesmo caminho de rede do navegador (proxy incluso).
    const status = (url) => page.evaluate(async (u) => (await fetch(u)).status, url);
    const manifest = await page.evaluate(async (u) => (await fetch(u)).json(), base + '/manifest.webmanifest');
    assert.equal(manifest.display, 'standalone');
    for (const icon of manifest.icons) {
      assert.equal(await status(base + icon.src), 200, `ícone ${icon.src}`);
    }
    assert.equal(await status(base + '/icons/apple-touch-icon.png'), 200);
  });

  check('pré-visualização abre as abas Garagem, Lembretes e Perfil', async () => {
    await page.getByRole('button', { name: 'Explorar a navegação (pré-visualização)' }).click();
    await page.waitForURL('**/garage');
    await page.getByText('Você ainda não cadastrou seu veículo.', { exact: false }).waitFor();
    await page.getByRole('tab', { name: /Lembretes/ }).click();
    await page.getByText('Nenhum lembrete ainda').waitFor();
    await page.getByRole('tab', { name: /Perfil/ }).click();
    await page.getByText('Pré-visualização sem conta', { exact: false }).waitFor();
  });

  check('OCR local (Tesseract.js) lê a nota fictícia nítida', async () => {
    await page.getByRole('button', { name: 'Testar leitura de nota (OCR)' }).click();
    await page.waitForURL('**/dev/ocr-spike');
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.getByRole('button', { name: 'Usar nota fictícia de exemplo' }).click();
    await page.getByTestId('ocr-result').waitFor({ timeout: 120_000 });
    const text = await page.getByTestId('ocr-result').innerText();
    console.log('    ' + text.split('\n').slice(0, 9).join('\n    '));
    assert.match(text, /R\$\s?457,90/);
    assert.match(text, /2025-03-14/);
    assert.match(text, /OFICINA MODELO FICTICIA/);
    const external = requests.filter((u) => !u.startsWith(base) && !u.startsWith('blob:') && !u.startsWith('data:'));
    assert.deepEqual(external, [], 'OCR fez requisições externas');
  });

  check('OCR local lê a nota fictícia em "foto" (inclinada/desfocada) via galeria', async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Escolher da galeria' }).click();
    await (await chooser).setFiles(path.join(root, 'tests', 'fixtures', 'nota-ficticia-foto.jpg'));
    await page.getByText('Leitura nº 2').waitFor({ timeout: 120_000 });
    const text = await page.getByTestId('ocr-result').innerText();
    console.log('    ' + text.split('\n').slice(0, 9).join('\n    '));
    assert.match(text, /Campos sugeridos: [2-4] de 4/);
  });

  let failed = 0;
  for (const { name, fn } of results) {
    try {
      await fn();
      console.log(`✔ ${name}`);
    } catch (e) {
      failed++;
      console.log(`✘ ${name}\n    ${e instanceof Error ? e.message : e}`);
    }
  }
  const isLocal = (u) => u.startsWith(base) || u.startsWith('blob:') || u.startsWith('data:');
  const external = [...new Set(allRequests.filter((u) => !isLocal(u)))];
  if (external.length) {
    console.log('Requisições para fora do site:\n  ' + external.join('\n  '));
    failed++;
  } else {
    console.log(`✔ nenhuma requisição externa (${allRequests.length} requisições, todas em ${base})`);
  }
  const relevantErrors = consoleErrors.filter((e) => !/favicon/i.test(e));
  if (relevantErrors.length) {
    console.log('Erros no console do navegador:\n  ' + relevantErrors.join('\n  '));
    failed++;
  }
  console.log(failed ? `\n${failed} falha(s)` : '\nTodos os testes de fumaça passaram.');
  process.exitCode = failed ? 1 : 0;
} finally {
  await browser.close();
  server?.close();
}
