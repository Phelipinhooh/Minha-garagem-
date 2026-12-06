#!/usr/bin/env node
/**
 * E2E web da Etapa 6 (Histórico): build de produção contra o Supabase LOCAL.
 * Filtros (tipo, período, combinados, limpar, vazio), persistência ao voltar
 * e recarregar, dados do OCR no detalhe e correção auditada do hodômetro.
 * Só dados sintéticos (usuário @example.test).
 *
 * Uso: npm run test:web-history   (com `npm run db:start` já de pé)
 */
import assert from 'node:assert/strict';

import { adminClient, buildForLocal, createClient, openBrowser, readLocalStack, runSteps } from './local-e2e.mjs';

const stack = readLocalStack();
buildForLocal(stack);
const admin = adminClient(stack);
const session = await openBrowser(stack);
const { base, page } = session;

const runId = `${Date.now()}`;
const email = `e2e-hist-${runId}@example.test`;
const password = `Senha-ficticia-${runId}`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const testId = (id) => page.getByTestId(id);
const button = (name) => page.getByRole('button', { name, exact: true });
let vehicleId;
let client;
const ids = {};

const rows = () => page.locator('[data-testid^="maintenance-row-"]');
const history = () => `${base}/vehicles/${vehicleId}/maintenance`;
async function chooseCategory(name) {
  await testId('history-filter-category').click();
  await page.getByRole('button', { name, exact: true }).click();
}
async function setDate(id, value) {
  await testId(id).fill(value);
  await testId(id).blur();
}
async function count(text) {
  await testId('maintenance-count').getByText(text).waitFor();
}

const steps = [
  ['dados: usuário sintético, moto de 50.000 km e 4 manutenções em datas e tipos diferentes', async () => {
    const { error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Pessoa Fictícia Histórico', consents: { terms_of_use: 'v1', privacy_policy: 'v1', marketing: false } },
    });
    assert.equal(error, null);
    client = createClient(stack.API_URL, stack.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    await client.auth.signInWithPassword({ email, password });
    const { data: types } = await client.from('vehicle_types').select('id, code');
    const typeId = types.find((t) => t.code === 'motorcycle').id;
    const r = await client.rpc('create_vehicle', {
      p_vehicle_type_id: typeId,
      p_manufacture_year: 2020,
      p_current_odometer: 50000,
      p_custom_brand: 'Marca Fictícia',
      p_custom_model: 'Moto Fictícia',
      p_client_request_id: globalThis.crypto.randomUUID(),
    });
    assert.equal(r.error, null);
    vehicleId = r.data;
    const { data: cats } = await client.from('maintenance_categories').select('id, name').eq('is_system', true);
    const cat = (n) => cats.find((c) => c.name === n).id;
    const plan = [
      ['jan', 'Troca de óleo', '2025-01-15', 30000],
      ['fev', 'Freios', '2025-02-10', 32000],
      ['mar', 'Troca de óleo', '2025-03-20', 35000],
      ['hoje', 'Freios', today, 51000],
    ];
    for (const [key, category, date, km] of plan) {
      const m = await client.rpc('create_maintenance', {
        p_vehicle_id: vehicleId,
        p_client_request_id: globalThis.crypto.randomUUID(),
        p_maintenance_category_id: cat(category),
        p_item_name: `Item ${key}`,
        p_maintenance_date: date,
        p_odometer: km,
      });
      assert.equal(m.error, null, m.error?.message);
      ids[key] = m.data.maintenance_id;
    }
    await client.from('maintenance_ocr_results').insert({
      maintenance_id: ids.mar,
      user_id: (await client.auth.getUser()).data.user.id,
      provider: 'tesseractjs-on-device',
      reviewed_by_user: true,
      extracted_data: { issuerName: 'OFICINA MODELO FICTICIA LTDA', date: '2025-03-14', totalAmount: 457.9, brand: null, items: [] },
    });
    await page.goto(base + '/login');
    await testId('login-email').fill(email);
    await testId('login-password').fill(password);
    await button('Entrar').click();
    await page.waitForURL('**/garage');
  }],
  ['sem filtro: 4 manutenções, mais recente primeiro', async () => {
    await page.goto(history());
    await count('4 manutenções');
    assert.equal(await rows().count(), 4);
    assert.match(await rows().first().innerText(), /Item hoje/);
  }],
  ['filtro por tipo', async () => {
    await chooseCategory('Troca de óleo');
    await count('2 de 4 manutenções');
    assert.equal(await rows().count(), 2);
    await testId('history-filter-summary').waitFor();
  }],
  ['filtro por período combinado com o tipo', async () => {
    await setDate('history-filter-from', '2025-02-01');
    await setDate('history-filter-to', '2025-12-31');
    await count('1 de 4 manutenções');
    assert.match(await rows().first().innerText(), /Item mar/);
  }],
  ['período invertido mostra erro e não perde os dados', async () => {
    await setDate('history-filter-from', '2026-01-01');
    await testId('history-filter-error').getByText('O período inicial precisa ser anterior ou igual ao final.').waitFor();
    await setDate('history-filter-from', '2025-02-01');
  }],
  ['filtro sem resultado: estado vazio com atalho para limpar', async () => {
    await chooseCategory('Freios');
    await setDate('history-filter-to', '2025-02-05');
    await testId('history-empty-filtered').waitFor();
    await testId('history-empty-filtered').getByRole('button', { name: 'Limpar filtros' }).click();
    await count('4 manutenções');
  }],
  ['filtros sobrevivem a abrir o detalhe e voltar, e a recarregar a página', async () => {
    await chooseCategory('Troca de óleo');
    await count('2 de 4 manutenções');
    await rows().first().click();
    await page.waitForURL(/\/maintenances\/[0-9a-f-]{36}/);
    await page.goBack();
    await count('2 de 4 manutenções');
    await page.reload();
    await count('2 de 4 manutenções');
    await testId('history-filter-clear').click();
    await count('4 manutenções');
  }],
  ['detalhe mostra os dados lidos da nota como informação revisada, não certificada', async () => {
    await page.goto(`${base}/maintenances/${ids.mar}`);
    await testId('maintenance-ocr').waitFor();
    await testId('maintenance-ocr').getByText('OFICINA MODELO FICTICIA LTDA').waitFor();
    await testId('maintenance-ocr-disclaimer').getByText(/não são dados certificados/).waitFor();
    await page.goto(`${base}/maintenances/${ids.jan}`);
    await testId('maintenance-detail-km').waitFor();
    assert.equal(await testId('maintenance-ocr').count(), 0, 'sem OCR, sem o bloco');
  }],
  ['hodômetro: leituras e correção com confirmação e auditoria', async () => {
    await page.goto(`${base}/vehicles/${vehicleId}`);
    await button('Histórico do hodômetro e correções').click();
    await page.waitForURL(/\/odometer$/);
    await testId('odometer-current').getByText('51.000 km').waitFor();
    await testId('odometer-correct-32000').click();
    await testId('odometer-bounds').waitFor();
    await testId('odometer-correction-value').fill('33000');
    await testId('odometer-correction-reason').fill('Nota fictícia lida errado');
    await button('Revisar correção').click();
    await testId('odometer-correction-summary').getByText(/32\.000 km → 33\.000 km/).waitFor();
    await testId('odometer-correction-confirm').click();
    await page.getByText(/Correção registrada/).waitFor();
    await testId('odometer-reading-33000').waitFor();
    await testId('odometer-correction').getByText('Motivo: Nota fictícia lida errado').waitFor();
    const { data } = await admin.from('maintenance_records').select('odometer').eq('id', ids.fev).single();
    assert.equal(data.odometer, 33000, 'a manutenção vinculada recebe o km corrigido');
  }],
  ['correção fora da sequência é recusada com a regra do banco; maior leitura reduz o km atual', async () => {
    await testId('odometer-correct-33000').click();
    await testId('odometer-correction-value').fill('35000');
    await testId('odometer-correction-reason').fill('Tentativa fora da ordem');
    await button('Revisar correção').click();
    await page.getByText(/manter a ordem das leituras/).first().waitFor();
    await testId('odometer-correction-value').fill('34000');
    await button('Revisar correção').click();
    await testId('odometer-correction-confirm').click();
    await page.getByText(/Correção registrada/).waitFor();
    await testId('odometer-correct-51000').click();
    await testId('odometer-correction-value').fill('50500');
    await testId('odometer-correction-reason').fill('Painel lido errado');
    await button('Revisar correção').click();
    await page.getByText(/pode reduzir|diminui/).first().waitFor();
    await testId('odometer-correction-confirm').click();
    await testId('odometer-current').getByText('50.500 km').waitFor();
    assert.equal(await page.locator('[data-testid="odometer-correction"]').count(), 3);
  }],
];

await runSteps(session, steps, { title: 'Todos os testes E2E do Histórico passaram.', ignoreConsole: [/status of 400/] });
