#!/usr/bin/env node
/**
 * E2E web da Etapa 5 (Manutenções): build de produção contra o Supabase LOCAL.
 * Validações, OCR da nota FICTÍCIA no navegador (Tesseract.js local), revisão
 * obrigatória, itens múltiplos, hodômetro automático, retroativa, "Outros",
 * tipo personalizado, garantia, histórico, edição e exclusão com limpeza do
 * Storage. Só dados sintéticos (usuário @example.test, nota fictícia).
 *
 * Uso: npm run test:web-maintenance   (com `npm run db:start` já de pé)
 */
import assert from 'node:assert/strict';
import path from 'node:path';

import { adminClient, buildForLocal, createClient, openBrowser, readLocalStack, root, runSteps } from './local-e2e.mjs';

const stack = readLocalStack();
buildForLocal(stack);
const admin = adminClient(stack);
const session = await openBrowser(stack);
const { base, page } = session;

const runId = `${Date.now()}`;
const email = `e2e-maint-${runId}@example.test`;
const password = `Senha-ficticia-${runId}`;
const invoiceFixture = path.join(root, 'tests', 'fixtures', 'nota-ficticia-foto.jpg');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

const testId = (id) => page.getByTestId(id);
const button = (name) => page.getByRole('button', { name, exact: true });
let userId;
let vehicleId;

async function pickCategory(search, option) {
  await testId('maintenance-category').click();
  await testId('maintenance-category-search').fill(search);
  await page.getByRole('button', { name: option, exact: true }).click();
}
async function invoiceFiles() {
  const { data } = await admin.storage.from('maintenance-attachments').list(userId, { limit: 100 });
  const files = [];
  for (const folder of data ?? []) {
    const { data: inner } = await admin.storage.from('maintenance-attachments').list(`${userId}/${folder.name}`);
    for (const f of inner ?? []) files.push({ path: `${userId}/${folder.name}/${f.name}`, size: f.metadata?.size });
  }
  return files;
}
async function vehicleKm() {
  const { data } = await admin.from('vehicles').select('current_odometer').eq('id', vehicleId).single();
  return data.current_odometer;
}
async function openNewMaintenance() {
  await page.goto(`${base}/vehicles/${vehicleId}`);
  await button('+ Registrar manutenção').click();
  await page.waitForURL('**/maintenance/new');
  await testId('maintenance-odometer').waitFor();
}

const steps = [
  ['login de usuário sintético com uma moto de 25.000 km', async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Pessoa Fictícia Manutenção', consents: { terms_of_use: 'v1', privacy_policy: 'v1', marketing: false } },
    });
    assert.equal(error, null);
    userId = data.user.id;
    const client = createClient(stack.API_URL, stack.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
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
  ['detalhe do veículo: histórico vazio e botão de registrar', async () => {
    await page.goto(`${base}/vehicles/${vehicleId}`);
    await page.getByRole('button', { name: /Histórico de manutenções/ }).getByText('Nenhum registro').waitFor();
    await openNewMaintenance();
  }],
  ['validação: obrigatórios e km igual ao último com a mensagem padrão', async () => {
    await button('Salvar manutenção').click();
    await page.getByText('Escolha o tipo de manutenção.').waitFor();
    await page.getByText('Informe a peça ou o serviço.').waitFor();
    await page.getByText('Informe a quilometragem do hodômetro.').waitFor();
    await testId('maintenance-odometer').fill('25000');
    await button('Salvar manutenção').click();
    await page
      .getByText('Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 25.000 km.')
      .waitFor();
    await testId('maintenance-odometer').fill('-10');
    await button('Salvar manutenção').click();
    await page.getByText('A quilometragem deve ser um número inteiro, sem negativos.').waitFor();
    await testId('maintenance-amount').fill('85,999');
    await button('Salvar manutenção').click();
    await page.getByText('Valor inválido. Use o formato 85,90.').waitFor();
    await testId('maintenance-amount').fill('');
  }],
  ['OCR da nota fictícia (foto inclinada) preenche os campos, sem salvar sozinho', async () => {
    const before = await admin.from('maintenance_records').select('id', { count: 'exact', head: true }).eq('vehicle_id', vehicleId);
    const chooser = page.waitForEvent('filechooser');
    await button('Fotografar ou escolher a nota').click();
    await (await chooser).setFiles(invoiceFixture);
    await page.getByText(/Leitura concluída em/).waitFor({ timeout: 120_000 });
    assert.equal(await testId('maintenance-workshop').inputValue(), 'OFICINA MODELO FICTICIA LTDA');
    assert.equal(await testId('maintenance-amount').inputValue(), '457,90');
    assert.equal(await testId('maintenance-date').inputValue(), '2025-03-14');
    assert.match(await testId('maintenance-item-name').inputValue(), /OLEO MOTOR 10W40/);
    assert.ok((await page.getByText('Lido da nota, confira').count()) >= 4, 'campos marcados como sugestão');
    await testId('maintenance-item-3-name').waitFor();
    const after = await admin.from('maintenance_records').select('id', { count: 'exact', head: true }).eq('vehicle_id', vehicleId);
    assert.equal(after.count, before.count, 'o OCR não salva nada sozinho');
  }],
  ['revisão: corrige data e km, desmarca um item; salvar exige confirmar a revisão', async () => {
    await pickCategory('óleo', 'Troca de óleo');
    await testId('maintenance-date').fill(today);
    await testId('maintenance-odometer').fill('26000');
    await testId('maintenance-item-3-selected').click(); // mão de obra fica de fora
    await button('Salvar manutenção').click();
    await page.getByText('Confirme que você conferiu os dados lidos da nota.').waitFor();
    await testId('maintenance-reviewed').click();
    await button('Salvar manutenção').click();
    await page.waitForURL(/\/maintenances\/[0-9a-f-]{36}/);
    await page.getByText('Manutenção salva. Hodômetro do veículo: 26.000 km.').waitFor();
    await testId('maintenance-detail-amount').getByText('R$ 457,90').waitFor();
    await testId('maintenance-detail-workshop').getByText('OFICINA MODELO FICTICIA LTDA').waitFor();
    await page.getByText('Valores de cada item. O total pago é R$ 457,90.').waitFor();
    await page.getByText('Dados lidos da nota no aparelho e revisados por você.').waitFor();
    await page.waitForFunction(() => {
      const img = [...document.querySelectorAll('img')].find((i) => i.alt === 'Foto da nota fiscal');
      return img && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 15_000 });
    assert.equal(await vehicleKm(), 26000, 'hodômetro atualizado automaticamente');
    const files = await invoiceFiles();
    assert.equal(files.length, 1, 'uma nota no Storage');
    assert.ok(files[0].size <= 300 * 1024, `nota comprimida (${files[0].size} bytes)`);
    const { data: m } = await admin
      .from('maintenance_records')
      .select('ocr_processed, ocr_reviewed, maintenance_items(item_name), maintenance_ocr_results(extracted_data)')
      .eq('vehicle_id', vehicleId)
      .single();
    assert.equal(m.ocr_reviewed, true);
    assert.equal(m.maintenance_items.length, 3, 'só os itens selecionados');
    const saved = JSON.stringify(m.maintenance_ocr_results[0].extracted_data);
    assert.ok(!/CNPJ|rawText|DOCUMENTO FICTICIO/.test(saved), 'sem texto bruto da nota');
  }],
  ['"Outros" exige descrição; manutenção retroativa não muda o hodômetro', async () => {
    await openNewMaintenance();
    await pickCategory('outros', 'Outros');
    await testId('maintenance-item-name').fill('Lavagem técnica fictícia');
    await testId('maintenance-date').fill('2025-01-10');
    await testId('maintenance-odometer').fill('20000');
    await button('Salvar manutenção').click();
    await page.getByText('Descreva o tipo de manutenção.').waitFor();
    await testId('maintenance-custom-type').fill('Lavagem técnica');
    await button('Salvar manutenção').click();
    await page.getByText(/anterior ao cadastro do veículo, o hodômetro atual não muda/).waitFor();
    assert.equal(await vehicleKm(), 26000);
  }],
  ['tipo personalizado e garantia de 6 meses', async () => {
    await openNewMaintenance();
    await testId('maintenance-category').click();
    await testId('maintenance-category-manual').click();
    await testId('maintenance-new-category').fill(`Polimento fictício ${runId}`);
    await button('Criar tipo').click();
    await page.getByText(`Polimento fictício ${runId}`).first().waitFor();
    await testId('maintenance-item-name').fill('Polimento de carenagem');
    await testId('maintenance-odometer').fill('27.000');
    await page.getByRole('radio', { name: 'Meses' }).click();
    await testId('maintenance-warranty-value').fill('6');
    await testId('maintenance-warranty-preview').getByText(/Garantia até \d{2}\/\d{2}\/\d{4}/).waitFor();
    await button('Salvar manutenção').click();
    await page.getByText('Manutenção salva. Hodômetro do veículo: 27.000 km.').waitFor();
    await testId('maintenance-detail-warranty').getByText(/Garantia até/).waitFor();
  }],
  ['histórico em ordem cronológica; recarregar mantém tudo', async () => {
    await page.goto(`${base}/vehicles/${vehicleId}/maintenance`);
    await testId('maintenance-count').getByText('3 manutenções').waitFor();
    await page.reload();
    await testId('maintenance-count').getByText('3 manutenções').waitFor();
    const rows = await page.locator('[data-testid^="maintenance-row-"]').allInnerTexts();
    assert.match(rows[0], /Polimento de carenagem/);
    assert.match(rows[1], /OLEO MOTOR 10W40/);
    assert.match(rows[2], /Lavagem técnica fictícia[\s\S]*anterior ao cadastro/);
  }],
  ['edição: valor e km da mais recente; reduzir o hodômetro é recusado', async () => {
    await page.locator('[data-testid^="maintenance-row-"]').first().click();
    await button('Editar manutenção').click();
    await page.waitForURL('**/edit');
    await testId('maintenance-odometer').fill('26500');
    await button('Salvar alterações').click();
    await page.getByText(/reduziria o hodômetro atual do veículo \(27\.000 km\)/).waitFor();
    await testId('maintenance-odometer').fill('27100');
    await testId('maintenance-amount').fill('150,00');
    await button('Salvar alterações').click();
    await page.waitForURL(/\/maintenances\/[0-9a-f-]{36}$/);
    await testId('maintenance-detail-km').getByText('27.100 km').waitFor();
    await testId('maintenance-detail-amount').getByText('R$ 150,00').waitFor();
    assert.equal(await vehicleKm(), 27100);
  }],
  ['exclusão: apaga a nota do Storage e não reduz o hodômetro', async () => {
    await page.goto(`${base}/vehicles/${vehicleId}/maintenance`);
    await page.locator('[data-testid^="maintenance-row-"]', { hasText: 'OLEO MOTOR' }).click();
    await button('Excluir manutenção').click();
    await page.getByText(/o km atual do veículo não diminui/).waitFor();
    await page.getByRole('button', { name: 'Excluir manutenção' }).last().click();
    await page.waitForURL(new RegExp(`/vehicles/${vehicleId}$`));
    await testId('vehicle-km').getByText('27.100 km').waitFor();
    await page.getByRole('button', { name: /Histórico de manutenções/ }).getByText('2 manutenções').waitFor();
    assert.deepEqual(await invoiceFiles(), [], 'nota apagada do Storage');
    assert.equal(await vehicleKm(), 27100);
  }],
];

await runSteps(session, steps, { title: 'Todos os testes E2E de Manutenções passaram.', ignoreConsole: [/status of 400/] });
