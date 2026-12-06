#!/usr/bin/env node
/**
 * Fluxo do iPhone no build web/PWA de pré-visualização (sem Supabase, como o
 * de homologação), em Chromium com perfil iPhone 13, em dois modos:
 *  - "safari": aba normal do Safari (sem áreas seguras);
 *  - "tela cheia": app aberto pela Tela de Início (display-mode standalone,
 *    áreas seguras de 47 px em cima e 34 px embaixo, janela de 844 px).
 *
 * Verifica o layout (cabeçalho e abas fora das áreas do sistema, sem espaço
 * duplicado, sem rótulos cortados, sem transbordo, raiz na altura da janela) e
 * o seletor de fotos do teste de OCR: input real no documento (não
 * display:none) aberto por input.click() no toque, mesma foto duas vezes,
 * seletor fechado sem escolha não trava a tela, câmera com capture.
 *
 * Uso: npm run test:web-iphone   (ou node tests/e2e/web-iphone.mjs --no-build)
 * Contra um deploy já publicado: IPHONE_BASE_URL=https://minha-garagem.expo.app node tests/e2e/web-iphone.mjs
 * Capturas: IPHONE_SHOTS_DIR=<pasta> grava as telas (escala 2) nessa pasta.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { serveDist } from './serve-dist.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = path.join(root, 'dist-e2e');
const shotsDir = process.env.IPHONE_SHOTS_DIR;
const fixture = path.join(root, 'tests', 'fixtures', 'nota-ficticia-foto.jpg');
const INSETS = { top: 47, bottom: 34, left: 0, right: 0 };

// Modo com backend (IPHONE_LOGIN=1): sem pré-visualização; cria uma conta sintética
// pela API pública (anon) e entra pelo formulário. Pula o teste de OCR (só existe na pré-visualização).
const loginMode = process.env.IPHONE_LOGIN === '1';
const supaUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const synth = { name: 'Pessoa Ficticia iPhone', email: `e2e-iphone-${Date.now()}@example.com`, password: `Senha-ficticia-${Date.now()}` };
if (loginMode) {
  const { createClient } = createRequire(import.meta.url)('@supabase/supabase-js');
  const { error } = await createClient(supaUrl, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } }).auth.signUp({
    email: synth.email, password: synth.password,
    options: { data: { full_name: synth.name, consents: { terms_of_use: 'v1', privacy_policy: 'v1', marketing: false } } },
  });
  if (error) throw error;
}
async function enter(page) {
  if (!loginMode) return page.getByRole('button', { name: 'Explorar a navegação (pré-visualização)' }).click();
  await page.getByTestId('login-email').fill(synth.email);
  await page.getByTestId('login-password').fill(synth.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

const remoteBase = process.env.IPHONE_BASE_URL?.replace(/\/+$/, '');
if (!remoteBase && !process.argv.includes('--no-build')) {
  console.log('Gerando build web de pré-visualização (sem Supabase)…');
  const env = { ...process.env, EXPO_OFFLINE: '1', EXPO_PUBLIC_APP_ENV: 'staging' };
  delete env.EXPO_PUBLIC_SUPABASE_URL;
  delete env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  for (const [cmd, args] of [
    ['node', ['scripts/copy-ocr-assets.mjs']],
    ['npx', ['expo', 'export', '-p', 'web', '--output-dir', 'dist-e2e', '--clear']],
  ]) {
    const r = spawnSync(cmd, args, { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
}

const server = remoteBase ? null : await serveDist(outDir);
const base = remoteBase ?? `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const consoleErrors = [];
const external = [];
let failed = 0;

async function open(mode) {
  const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: shotsDir ? 2 : 1 });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`[${mode}] ${m.text()}`));
  page.on('pageerror', (e) => consoleErrors.push(`[${mode}] ${e}`));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(base) && !(supaUrl && loginMode && u.startsWith(supaUrl)) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u);
  });
  // Registra como o seletor de arquivo é aberto (o Safari do iOS ignora cliques sintéticos).
  await page.addInitScript(() => {
    const log = (window.__filePicks = []);
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (this.type === 'file') {
        log.push({ via: 'click', connected: this.isConnected, display: getComputedStyle(this).display, accept: this.accept, capture: this.getAttribute('capture'), value: this.value });
      }
      return click.call(this);
    };
    const dispatch = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (event) {
      if (this instanceof HTMLInputElement && this.type === 'file' && event.type === 'click') log.push({ via: 'dispatchEvent' });
      return dispatch.call(this, event);
    };
  });
  if (mode === 'tela cheia') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: INSETS });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  return { context, page, insets: mode === 'tela cheia' ? INSETS : { top: 0, bottom: 0, left: 0, right: 0 } };
}

async function shot(page, name) {
  if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `${name}.png`) });
}

/** Medidas do layout da tela atual. */
function measure(page, headerTitle) {
  return page.evaluate((title) => {
    const r = (e) => e?.getBoundingClientRect();
    const heading = [...document.querySelectorAll('[role=heading]')].find((e) => e.innerText.trim() === title);
    const tablist = document.querySelector('[role=tablist]');
    const labels = [...document.querySelectorAll('[role=tab]')].map((tab) => {
      const label = [...tab.querySelectorAll('*')].find((e) => e.children.length === 0 && ['Garagem', 'Lembretes', 'Perfil'].includes(e.innerText?.trim()));
      return { text: label.innerText.trim(), clipped: label.scrollHeight > label.clientHeight + 1 };
    });
    let tabBar = tablist;
    while (tabBar && tabBar.parentElement && r(tabBar.parentElement).height < innerHeight * 0.5) tabBar = tabBar.parentElement;
    // Cabeçalho: o bloco do topo que contém o título.
    let header = heading;
    while (header && header.parentElement && r(header.parentElement).height < innerHeight * 0.3) header = header.parentElement;
    return {
      innerWidth,
      innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      rootHeight: document.getElementById('root').getBoundingClientRect().height,
      headingTop: r(heading)?.top,
      headerBottom: r(header)?.bottom,
      tabListBottom: r(tablist)?.bottom,
      tabBarBottom: r(tabBar)?.bottom,
      labels,
    };
  }, headerTitle);
}

/** Primeiro elemento de conteúdo (texto) abaixo do cabeçalho. */
function firstContentTop(page, text) {
  return page.evaluate((t) => {
    const el = [...document.querySelectorAll('div')].find((e) => e.children.length === 0 && e.innerText?.toLowerCase().startsWith(t.toLowerCase()));
    return el?.getBoundingClientRect().top;
  }, text);
}

async function run(name, fn) {
  try {
    await fn();
    console.log(`✔ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✘ ${name}\n    ${e instanceof Error ? e.message.split('\n').slice(0, 6).join('\n    ') : e}`);
  }
}

try {
  for (const mode of ['safari', 'tela cheia']) {
    const { context, page, insets } = await open(mode);
    const tag = mode === 'safari' ? 'safari' : 'tela-cheia';

    await run(`[${mode}] login sem cabeçalho respeita as áreas seguras`, async () => {
      await page.goto(base + '/');
      await page.waitForURL('**/login');
      await page.getByRole('button', loginMode ? { name: 'Entrar', exact: true } : { name: 'Explorar a navegação (pré-visualização)' }).waitFor();
      await page.waitForTimeout(300);
      await shot(page, `${tag}-login`);
      const m = await page.evaluate(() => ({ rootHeight: document.getElementById('root').getBoundingClientRect().height, innerHeight, scrollWidth: document.documentElement.scrollWidth, innerWidth }));
      assert.equal(m.rootHeight, m.innerHeight, 'raiz deve ocupar a altura da janela');
      assert.equal(m.scrollWidth, m.innerWidth, 'transbordo horizontal');
      // O bloco de conteúdo da tela (padding 16) fica entre as áreas seguras.
      const box = await page.evaluate(() => {
        const el = [...document.querySelectorAll('#root div')].find((d) => getComputedStyle(d).paddingTop === '16px' && getComputedStyle(d).paddingBottom === '16px');
        const r = el.getBoundingClientRect();
        return [r.top, innerHeight - r.bottom];
      });
      // No login real o formulário é mais alto que a janela: rola, então a base pode passar da tela.
      if (loginMode) assert.ok(box[0] === insets.top && box[1] <= insets.bottom, `login: topo ${box[0]}, base ${box[1]}`);
      else assert.deepEqual(box, [insets.top, insets.bottom], 'tela sem cabeçalho aplica as áreas de cima e de baixo');
    });

    const firstContent = loginMode
      ? { Garagem: 'Você ainda não cadastrou', Lembretes: 'Lembretes na versão web', Perfil: 'Conta' }
      : { Garagem: 'Sua garagem está vazia', Lembretes: 'Lembretes na versão web', Perfil: 'Pré-visualização sem conta' };
    const contentTops = {};
    await run(`[${mode}] abas Garagem, Lembretes e Perfil em tela cheia, sem cortes`, async () => {
      await enter(page);
      await page.waitForURL('**/garage');
      for (const [tab, title] of [['Garagem', 'Minha Garagem'], ['Lembretes', 'Lembretes'], ['Perfil', 'Perfil']]) {
        await page.getByRole('tab', { name: new RegExp(tab) }).click();
        await page.getByText(firstContent[tab], { exact: false }).first().waitFor();
        await page.waitForTimeout(300);
        await shot(page, `${tag}-${tab.toLowerCase()}`);
        const m = await measure(page, title);
        assert.equal(m.scrollWidth, m.innerWidth, `${tab}: transbordo horizontal`);
        assert.equal(m.rootHeight, m.innerHeight, `${tab}: raiz deve ocupar a altura da janela`);
        assert.ok(m.headingTop >= insets.top, `${tab}: título do cabeçalho sob a barra de status (${m.headingTop} < ${insets.top})`);
        assert.ok(Math.abs(m.tabBarBottom - m.innerHeight) <= 1, `${tab}: barra de abas deve ir até a base`);
        assert.ok(m.innerHeight - m.tabListBottom >= insets.bottom, `${tab}: abas sob o indicador inferior`);
        for (const l of m.labels) assert.ok(!l.clipped, `${tab}: rótulo "${l.text}" cortado`);
        if (tab !== 'Garagem') contentTops[tab] =
          (loginMode ? (await page.getByText(firstContent[tab], { exact: tab === 'Perfil' }).first().boundingBox()).y : await firstContentTop(page, firstContent[tab])) - m.headerBottom;
      }
    });

    await run(`[${mode}] conteúdo das abas sem área segura duplicada sob o cabeçalho`, async () => {
      // A distância cabeçalho → primeiro conteúdo é o espaçamento da tela (16 px), sem os 47 px.
      for (const [tab, gap] of Object.entries(contentTops)) {
        assert.ok(gap >= 0 && gap <= 40, `${tab}: ${gap}px entre o cabeçalho e o conteúdo`);
      }
    });

    if (mode === 'tela cheia' && !loginMode) {
      const gallery = page.getByRole('button', { name: 'Escolher da galeria' });
      await run('[tela cheia] tela de pilha (teste de OCR): cabeçalho fora da barra de status', async () => {
        await page.getByRole('tab', { name: /Perfil/ }).tap();
        await page.getByRole('button', { name: 'Testar leitura de nota (OCR)' }).tap();
        await gallery.waitFor();
        const top = await page.evaluate(() => [...document.querySelectorAll('[role=heading]')].find((e) => e.innerText.trim() === 'Teste de OCR')?.getBoundingClientRect().top);
        assert.ok(top >= insets.top, `cabeçalho da pilha sob a barra de status (${top} < ${insets.top})`);
      });

      await run('[tela cheia] OCR: galeria abre por toque, mesma foto duas vezes e fechar sem escolher não trava', async () => {
        await gallery.waitFor();

        for (const n of [1, 2]) {
          const chooser = page.waitForEvent('filechooser');
          await gallery.tap();
          await (await chooser).setFiles(fixture); // a mesma foto nas duas vezes
          await page.getByText(`Leitura nº ${n}`).waitFor({ timeout: 120_000 });
        }
        await shot(page, `${tag}-ocr-galeria`);

        // Seletor aberto e fechado sem escolher (o iOS pode nem avisar): nada fica ocupado.
        const ignored = page.waitForEvent('filechooser');
        await gallery.tap();
        await ignored;
        assert.ok(await gallery.isEnabled(), 'botão da galeria desativado após fechar o seletor');
        await page.getByRole('button', { name: 'Usar nota fictícia de exemplo' }).tap();
        await page.getByText('Leitura nº 3').waitFor({ timeout: 120_000 });
        const chooser = page.waitForEvent('filechooser');
        await gallery.tap();
        await (await chooser).setFiles(fixture);
        await page.getByText('Leitura nº 4').waitFor({ timeout: 120_000 });

        // Câmera: mesmo input, com capture.
        const camera = page.waitForEvent('filechooser');
        await page.getByRole('button', { name: 'Fotografar' }).tap();
        await camera;

        const picks = await page.evaluate(() => window.__filePicks);
        assert.ok(picks.length >= 5, `aberturas registradas: ${picks.length}`);
        assert.ok(!picks.some((p) => p.via === 'dispatchEvent'), 'clique sintético (ignorado pelo Safari do iOS)');
        for (const p of picks) {
          assert.ok(p.connected, 'input fora do documento');
          assert.notEqual(p.display, 'none', 'input com display:none');
          assert.equal(p.accept, 'image/*');
          assert.equal(p.value, '', 'value não foi limpo antes de abrir');
        }
        assert.equal(picks.at(-1).capture, 'environment', 'câmera sem capture');
        assert.ok(picks.slice(0, -1).every((p) => p.capture === null), 'galeria não deve ter capture');
        assert.equal(await page.locator('input[type=file]').count(), 1, 'inputs de arquivo acumulados no documento');
      });
    }
    await context.close();
  }

  const relevant = consoleErrors.filter((e) => !/favicon/i.test(e));
  if (relevant.length) {
    failed++;
    console.log('Erros no console:\n  ' + relevant.join('\n  '));
  }
  if (external.length) {
    failed++;
    console.log('Requisições externas:\n  ' + [...new Set(external)].join('\n  '));
  }
  console.log(failed ? `\n${failed} falha(s)` : '\nFluxo do iPhone (layout e seletor de fotos) passou.');
  process.exitCode = failed ? 1 : 0;
} finally {
  await browser.close();
  server?.close();
}
