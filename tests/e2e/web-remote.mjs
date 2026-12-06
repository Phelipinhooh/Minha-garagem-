#!/usr/bin/env node
/**
 * E2E contra o Supabase de HOMOLOGAÇÃO (projeto real), só com a chave anon
 * pública e dados sintéticos: signup, garagem, manutenção digitada e, por API
 * com DUAS contas, a validação de RLS (uma conta não lê nem escreve na outra).
 *
 * Variáveis: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY (públicas).
 * Nunca usa service_role. Limpeza dos usuários e2e-*@example.com:
 *   node scripts/remote-cleanup.mjs --apply
 * Uso: npm run test:web-remote   (--no-build reaproveita dist-e2e)
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { outDir, root } from './local-e2e.mjs';
import { serveDist } from './serve-dist.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const { createClient } = require('@supabase/supabase-js');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anon || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw new Error('Defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY.');

if (!process.argv.includes('--no-build')) {
  console.log('Gerando build web de staging com o Supabase de homologação…');
  const b = spawnSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', 'dist-e2e', '--clear'], {
    cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, EXPO_OFFLINE: '1', EXPO_PUBLIC_APP_ENV: 'staging' },
  });
  if (b.status !== 0) process.exit(b.status ?? 1);
}

const runId = `${Date.now()}`;
const userA = { name: 'Pessoa Fictícia A', email: `e2e-a-${runId}@example.com`, password: `Senha-ficticia-${runId}` };
const userB = { name: 'Pessoa Fictícia B', email: `e2e-b-${runId}@example.com`, password: `Senha-ficticia-B-${runId}` };
const plate = `ZZR-${runId.slice(-4)}`;
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const fresh = () => createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

const server = await serveDist(outDir);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 })).newPage();
const consoleErrors = [];
const external = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(String(e)));
page.on('request', (r) => {
  const u = r.url();
  if (!u.startsWith(base) && !u.startsWith(url) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u);
});

const testId = (id) => page.getByTestId(id);
const button = (name) => page.getByRole('button', { name, exact: true });
let vehicleId;
let a;
let b;

const steps = [
  ['signup da conta A com aceites leva à garagem (sem confirmação de e-mail)', async () => {
    await page.goto(base + '/');
    await page.waitForURL('**/login');
    await button('Criar conta').click();
    await testId('signup-name').fill(userA.name);
    await testId('signup-email').fill(userA.email);
    await testId('signup-password').fill(userA.password);
    await testId('signup-confirm').fill(userA.password);
    await testId('signup-terms').click();
    await testId('signup-privacy').click();
    await button('Criar conta').click();
    await page.waitForURL('**/garage', { timeout: 20_000 });
    await page.getByText('Você ainda não cadastrou seu veículo.', { exact: false }).waitFor();
    await page.reload();
    await page.waitForURL('**/garage');
  }],
  ['cadastra veículo (catálogo do seed) e a leitura de cadastro', async () => {
    await button('+ Adicionar veículo').click();
    await page.getByRole('radio', { name: 'Carro' }).click();
    for (const [id, search, option] of [['vehicle-brand', 'volks', 'Volkswagen'], ['vehicle-model', 'go', 'Gol']]) {
      await testId(id).click();
      await testId(`${id}-search`).fill(search);
      await page.getByRole('button', { name: option, exact: true }).click();
    }
    await testId('vehicle-year').fill('2020');
    await testId('vehicle-plate').fill(plate);
    await testId('vehicle-odometer').fill('25000');
    await button('Salvar veículo').click();
    await page.waitForURL(/\/vehicles\/[0-9a-f-]{36}$/);
    vehicleId = /vehicles\/([0-9a-f-]{36})/.exec(page.url())[1];
    await testId('vehicle-km').getByText('25.000 km').waitFor();
  }],
  ['manutenção digitada: km maior atualiza o hodômetro; km menor é recusado', async () => {
    await button('+ Registrar manutenção').click();
    await page.waitForURL('**/maintenance/new');
    await testId('maintenance-category').click();
    await testId('maintenance-category-search').fill('óleo');
    await page.getByRole('button', { name: 'Troca de óleo', exact: true }).click();
    await testId('maintenance-item-name').fill('Óleo fictício');
    await testId('maintenance-date').fill(today);
    await testId('maintenance-odometer').fill('24000');
    await button('Salvar manutenção').click();
    await page.getByText(/Quilometragem inválida/).waitFor();
    await testId('maintenance-odometer').fill('26000');
    await button('Salvar manutenção').click();
    await page.getByText('Manutenção salva. Hodômetro do veículo: 26.000 km.').waitFor();
  }],
  ['sair e entrar de novo mantém os dados', async () => {
    await page.getByRole('tab', { name: /Perfil/ }).click().catch(async () => { await page.goto(base + '/profile'); });
    await button('Sair').click();
    await page.waitForURL('**/login');
    await testId('login-email').fill(userA.email);
    await testId('login-password').fill(userA.password);
    await button('Entrar').click();
    await page.waitForURL('**/garage');
    await page.getByText('Volkswagen Gol').first().waitFor();
  }],
  ['RLS: conta A (API) enxerga os próprios dados; conta B é criada', async () => {
    a = fresh();
    const si = await a.auth.signInWithPassword({ email: userA.email, password: userA.password });
    assert.equal(si.error, null);
    const mine = await a.from('vehicles').select('id, current_odometer');
    assert.equal(mine.data.length, 1);
    assert.equal(mine.data[0].current_odometer, 26000);
    b = fresh();
    const su = await b.auth.signUp({
      email: userB.email, password: userB.password,
      options: { data: { full_name: userB.name, consents: { terms_of_use: 'v1', privacy_policy: 'v1', marketing: false } } },
    });
    assert.equal(su.error, null, su.error?.message);
    if (!su.data.session) assert.equal((await b.auth.signInWithPassword({ email: userB.email, password: userB.password })).error, null);
  }],
  ['RLS: conta B não LÊ nada da conta A', async () => {
    for (const table of ['vehicles', 'maintenance_records', 'maintenance_items', 'odometer_readings', 'odometer_corrections', 'maintenance_reminders', 'user_consents']) {
      const r = await b.from(table).select('*');
      assert.equal(r.error, null, `${table}: ${r.error?.message}`);
      assert.equal(r.data.filter((row) => (row.user_id ?? 'b') !== (row.user_id && r.data[0]?.user_id)).length, 0);
      if (table !== 'user_consents') assert.equal(r.data.length, 0, `${table} vazio para B`);
    }
    const byId = await b.from('vehicles').select('*').eq('id', vehicleId);
    assert.equal(byId.data.length, 0, 'B não lê o veículo de A nem pelo id');
    const profiles = await b.from('profiles').select('email');
    assert.deepEqual(profiles.data.map((p) => p.email), [userB.email]);
    const anon = await fresh().from('vehicles').select('*');
    assert.equal(anon.data?.length ?? 0, 0, 'anônimo não lê veículos');
  }],
  ['RLS: conta B não ESCREVE na conta A (update, delete, insert, RPCs, Storage)', async () => {
    const upd = await b.from('vehicles').update({ engine_description: 'invadido' }).eq('id', vehicleId).select();
    assert.equal(upd.error, null, 'o update é válido: só a RLS pode impedi-lo');
    assert.equal(upd.data.length, 0, 'update de B não afeta A');
    const del = await b.from('vehicles').delete().eq('id', vehicleId).select();
    assert.equal(del.error, null);
    assert.equal(del.data.length, 0, 'delete de B não afeta A');
    const { data: me } = await b.auth.getUser();
    const ins = await b.from('vehicles').insert({ user_id: (await a.auth.getUser()).data.user.id, vehicle_type_id: 1, year: 2020 });
    assert.ok(ins.error, 'B não insere veículo em nome de A');
    const odo = await b.rpc('update_odometer', { p_vehicle_id: vehicleId, p_odometer: 99999 });
    assert.match(JSON.stringify(odo.error), /vehicle_not_found/, 'B não atualiza o hodômetro de A');
    const del2 = await b.rpc('delete_vehicle', { p_vehicle_id: vehicleId });
    assert.match(JSON.stringify(del2.error), /vehicle_not_found/, 'B não exclui o veículo de A');
    const idA = (await a.auth.getUser()).data.user.id;
    for (const bucket of ['vehicle-photos', 'maintenance-attachments']) {
      const up = await b.storage.from(bucket).upload(`${idA}/intruso.jpg`, new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' }));
      assert.ok(up.error, `B não grava na pasta de A em ${bucket}`);
      const ls = await b.storage.from(bucket).list(idA);
      assert.equal(ls.data?.length ?? 0, 0, `B não lista a pasta de A em ${bucket}`);
    }
    assert.ok(me.user);
  }],
  ['RLS: dados da conta A seguem intactos depois das tentativas de B', async () => {
    const mine = await a.from('vehicles').select('id, current_odometer, engine_description');
    assert.equal(mine.data.length, 1);
    assert.equal(mine.data[0].current_odometer, 26000);
    assert.notEqual(mine.data[0].engine_description, 'invadido');
    const m = await a.from('maintenance_records').select('id');
    assert.equal(m.data.length, 1);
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
      console.log(`✘ ${name}\n    ${String(e instanceof Error ? e.message : e).split('\n').slice(0, 4).join('\n    ')}`);
      await page.screenshot({ path: `${outDir}/falha-remota.png` }).catch(() => undefined);
      break;
    }
  }
  const relevant = consoleErrors.filter((e) => !/favicon/i.test(e) && !/status of 4\d\d/.test(e));
  if (relevant.length) { failed++; console.log('Erros no console:\n  ' + relevant.join('\n  ')); }
  if (external.length) { failed++; console.log('Requisições externas:\n  ' + external.join('\n  ')); }
  console.log(failed ? `\n${failed} falha(s)` : '\nE2E remoto ok (signup, garagem, manutenção, RLS entre duas contas)');
  process.exitCode = failed ? 1 : 0;
} finally {
  await browser.close();
  server.close();
}
