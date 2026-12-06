#!/usr/bin/env node
/**
 * E2E web da Etapa 7 (Lembretes): build de produção contra o Supabase LOCAL.
 * Cadastro por data, por km e por ambos, validações, status (em dia, próximo,
 * vencido, concluído), conclusão, edição, exclusão, estado mudando com o
 * hodômetro, atalho no detalhe do veículo e aviso de limitação no web.
 * Só dados sintéticos (usuário @example.test).
 *
 * Uso: npm run test:web-reminders   (com `npm run db:start` já de pé)
 */
import assert from 'node:assert/strict';

import { adminClient, buildForLocal, createClient, openBrowser, readLocalStack, runSteps } from './local-e2e.mjs';

const stack = readLocalStack();
buildForLocal(stack);
const admin = adminClient(stack);
const session = await openBrowser(stack);
const { base, page } = session;

const runId = `${Date.now()}`;
const email = `e2e-rem-${runId}@example.test`;
const password = `Senha-ficticia-${runId}`;
const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
};
const testId = (id) => page.getByTestId(id);
const button = (name) => page.getByRole('button', { name, exact: true });
const card = (description) => testId(`reminder-${description}`);
let vehicleId;
let client;

async function chooseCategory(name) {
  await testId('reminder-category').click();
  await page.getByRole('button', { name, exact: true }).click();
}
async function fillReminder({ category = 'Troca de óleo', description, date, km }) {
  await chooseCategory(category);
  await testId('reminder-description').fill(description);
  if (date) {
    await testId('reminder-date').fill(date);
    await testId('reminder-date').blur();
  }
  if (km) await testId('reminder-odometer').fill(km);
}
async function openNew() {
  await page.goto(`${base}/reminders`);
  await testId('reminders-new').click();
  await page.waitForURL('**/reminders/new');
  await testId('reminder-description').waitFor();
}
async function saveNew(fields) {
  await openNew();
  await fillReminder(fields);
  await testId('reminder-submit').click();
  await page.waitForURL(/\/reminders$/);
  await card(fields.description).waitFor();
}
const status = (description) => card(description).getByTestId('reminder-status');
async function setKm(km) {
  const r = await client.rpc('update_odometer', { p_vehicle_id: vehicleId, p_odometer: km });
  assert.equal(r.error, null, r.error?.message);
}

const steps = [
  ['dados: usuário sintético com uma moto de 25.000 km e login', async () => {
    const { error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Pessoa Fictícia Lembretes', consents: { terms_of_use: 'v1', privacy_policy: 'v1', marketing: false } },
    });
    assert.equal(error, null);
    client = createClient(stack.API_URL, stack.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    await client.auth.signInWithPassword({ email, password });
    const { data: types } = await client.from('vehicle_types').select('id, code');
    const r = await client.rpc('create_vehicle', {
      p_vehicle_type_id: types.find((t) => t.code === 'motorcycle').id,
      p_manufacture_year: 2021,
      p_current_odometer: 25000,
      p_custom_brand: 'Marca Fictícia',
      p_custom_model: 'Moto Fictícia',
      p_client_request_id: globalThis.crypto.randomUUID(),
    });
    assert.equal(r.error, null);
    vehicleId = r.data;
    await page.goto(base + '/login');
    await testId('login-email').fill(email);
    await testId('login-password').fill(password);
    await button('Entrar').click();
    await page.waitForURL('**/garage');
  }],
  ['aba Lembretes: vazia, com o aviso da limitação do web', async () => {
    await page.goto(`${base}/reminders`);
    await page.getByText('Nenhum lembrete ainda').waitFor();
    await page.getByText('Lembretes na versão web').waitFor();
    await page.getByText(/não enviamos notificações nesta fase/).first().waitFor();
  }],
  ['validação: tipo, descrição e pelo menos um critério', async () => {
    await openNew();
    await testId('reminder-submit').click();
    await page.getByText('Escolha o tipo de manutenção.').waitFor();
    await page.getByText('Descreva o lembrete.').waitFor();
    await page.getByText('Informe a data prevista, a quilometragem prevista ou as duas.').waitFor();
    await testId('reminder-odometer').fill('25000');
    await testId('reminder-submit').click();
    await page.getByText(/maior que a atual \(25\.000 km\)/).waitFor();
    await testId('reminder-odometer').fill('');
    await testId('reminder-date').fill('2020-01-01');
    await testId('reminder-date').blur();
    await testId('reminder-submit').click();
    await page.getByText('A data prevista não pode ser anterior a hoje.').waitFor();
  }],
  ['cria por data (em 3 dias), por km (faltam 1.000) e por ambos', async () => {
    await saveNew({ description: 'Óleo por data', date: inDays(3) });
    await saveNew({ category: 'Freios', description: 'Freio por km', km: '26.000' });
    await saveNew({ category: 'Pneus', description: 'Pneu por ambos', date: inDays(60), km: '25.300' });
    await testId('reminders-count').getByText('3 lembretes').waitFor();
  }],
  ['status calculado e ordenado: próximos primeiro, depois em dia', async () => {
    await status('Óleo por data').getByText('Próximo do vencimento').waitFor();
    await status('Freio por km').getByText('Em dia').waitFor();
    await status('Pneu por ambos').getByText('Próximo do vencimento').waitFor(); // 300 km restantes
    await card('Óleo por data').getByText(/faltam 3 dias/).waitFor();
    await card('Freio por km').getByText(/faltam 1\.000 km/).waitFor();
    const order = await page.locator('[data-testid^="reminder-"]').evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-testid')).filter((id) => /^reminder-(Óleo|Freio|Pneu)/.test(id)),
    );
    assert.equal(order.at(-1), 'reminder-Freio por km', 'o único "em dia" fica por último');
    await testId('reminders-count').getByText(/2 pedem atenção/).waitFor();
  }],
  ['concluir e reabrir', async () => {
    await card('Óleo por data').getByTestId('reminder-complete').click();
    await status('Óleo por data').getByText('Concluído').waitFor();
    await testId('reminders-count').getByText(/1 pede atenção/).waitFor();
    await card('Óleo por data').getByTestId('reminder-reopen').click();
    await status('Óleo por data').getByText('Próximo do vencimento').waitFor();
  }],
  ['editar descrição e data', async () => {
    await card('Óleo por data').getByTestId('reminder-edit').click();
    await page.waitForURL(/\/reminders\/[0-9a-f-]{36}\/edit/);
    assert.equal(await testId('reminder-description').inputValue(), 'Óleo por data');
    await testId('reminder-description').fill('Óleo e filtro');
    await testId('reminder-date').fill(inDays(40));
    await testId('reminder-date').blur();
    await testId('reminder-submit').click();
    await page.waitForURL(/\/reminders$/);
    await status('Óleo e filtro').getByText('Em dia').waitFor();
  }],
  ['hodômetro sobe: por km vira próximo e depois vencido (por ambos vence pelo km)', async () => {
    await setKm(25600);
    await page.reload();
    await status('Freio por km').getByText('Próximo do vencimento').waitFor(); // faltam 400 km
    await setKm(26100);
    await page.reload();
    await status('Freio por km').getByText('Vencido').waitFor();
    await status('Pneu por ambos').getByText('Vencido').waitFor(); // km 25.300 ultrapassado, data longe
    await card('Freio por km').getByText(/ultrapassado em 100 km/).waitFor();
    const order = await page.locator('[data-testid^="reminder-"]').evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-testid')).filter((id) => /^reminder-(Óleo|Freio|Pneu)/.test(id)),
    );
    assert.deepEqual(order.slice(0, 2).sort(), ['reminder-Freio por km', 'reminder-Pneu por ambos'], 'vencidos no topo');
  }],
  ['detalhe do veículo: contagem real e atalho para os lembretes dele', async () => {
    await page.goto(`${base}/vehicles/${vehicleId}`);
    await page.getByText('3 lembretes').first().waitFor();
    await page.getByRole('button', { name: /Lembretes/ }).first().click();
    await page.waitForURL(/\/reminders\?veiculo=/);
    await testId('reminders-count').getByText(/3 lembretes/).waitFor();
    await testId('reminders-clear-filter').click();
    await testId('reminders-clear-filter').waitFor({ state: 'detached' });
  }],
  ['excluir com confirmação', async () => {
    await page.goto(`${base}/reminders`);
    await card('Pneu por ambos').getByTestId('reminder-delete').click();
    await page.getByText('Excluir lembrete?').waitFor();
    await page.getByRole('button', { name: 'Excluir lembrete', exact: true }).click();
    await card('Pneu por ambos').waitFor({ state: 'detached' });
    await testId('reminders-count').getByText('2 lembretes').waitFor();
    const { count } = await admin.from('maintenance_reminders').select('id', { count: 'exact', head: true }).eq('vehicle_id', vehicleId);
    assert.equal(count, 2);
  }],
  ['o lembrete de outro usuário não aparece (isolamento no navegador)', async () => {
    const { data } = await admin.auth.admin.createUser({ email: `e2e-rem-b-${runId}@example.test`, password, email_confirm: true });
    assert.ok(data.user);
    const other = createClient(stack.API_URL, stack.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    await other.auth.signInWithPassword({ email: `e2e-rem-b-${runId}@example.test`, password });
    const { data: rows } = await other.from('maintenance_reminders').select('id');
    assert.deepEqual(rows, []);
  }],
];

await runSteps(session, steps, { title: 'Todos os testes E2E de Lembretes passaram.', ignoreConsole: [/status of 400/] });
