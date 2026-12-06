#!/usr/bin/env node
/**
 * E2E web da Etapa 4 (Garagem): build de produção contra o Supabase LOCAL.
 * Cadastro pelo catálogo (com foto fictícia) e manual ("Outros"), contagem,
 * persistência ao recarregar, quilometragem, edição, exclusão com limpeza do
 * Storage. Só dados sintéticos: usuário @example.test, placa com prefixo
 * fictício "ZZ" e a ilustração tests/fixtures/veiculo-ficticio.jpg.
 *
 * Uso: npm run test:web-garage   (com `npm run db:start` já de pé)
 */
import assert from 'node:assert/strict';
import path from 'node:path';

import { adminClient, buildForLocal, openBrowser, readLocalStack, root, runSteps } from './local-e2e.mjs';

const stack = readLocalStack();
buildForLocal(stack);
const admin = adminClient(stack);
const session = await openBrowser(stack);
const { base, page } = session;

const runId = `${Date.now()}`;
const email = `e2e-garage-${runId}@example.test`;
const password = `Senha-ficticia-${runId}`;
// Placa sintaticamente válida com o prefixo fictício "ZZ" (ver docs/PLATES.md).
const plate = `ZZG-${runId.slice(-4)}`;
const fixture = path.join(root, 'tests', 'fixtures', 'veiculo-ficticio.jpg');

const testId = (id) => page.getByTestId(id);
const button = (name) => page.getByRole('button', { name, exact: true });
let userId;

async function pickFromSelect(selectTestId, search, option) {
  await testId(selectTestId).click();
  await testId(`${selectTestId}-search`).fill(search);
  await page.getByRole('button', { name: option, exact: true }).click();
}
async function photoListing() {
  const { data } = await admin.storage.from('vehicle-photos').list(userId, { limit: 100 });
  const files = [];
  for (const folder of data ?? []) {
    const { data: inner } = await admin.storage.from('vehicle-photos').list(`${userId}/${folder.name}`);
    for (const f of inner ?? []) files.push({ path: `${userId}/${folder.name}/${f.name}`, size: f.metadata?.size });
  }
  return files;
}
async function imageLoaded(name) {
  const img = page.getByRole('img', { name }).first();
  await img.waitFor();
  await page.waitForFunction(
    (label) => [...document.querySelectorAll(`img`)].some((i) => (i.alt === label || i.getAttribute('aria-label') === label) && i.complete && i.naturalWidth > 0),
    name,
    { timeout: 15_000 },
  );
}

const steps = [
  ['login de usuário sintético leva à garagem vazia', async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Pessoa Fictícia Garagem', consents: { terms_of_use: 'v1', privacy_policy: 'v1', marketing: false } },
    });
    assert.equal(error, null);
    userId = data.user.id;
    await page.goto(base + '/login');
    await testId('login-email').fill(email);
    await testId('login-password').fill(password);
    await button('Entrar').click();
    await page.waitForURL('**/garage');
    await page.getByText('Você ainda não cadastrou seu veículo.', { exact: false }).waitFor();
  }],
  ['validação: campos obrigatórios e placa inválida', async () => {
    await button('+ Adicionar veículo').click();
    await page.waitForURL('**/vehicles/new');
    await button('Salvar veículo').click();
    await page.getByText('Escolha o tipo de veículo.').waitFor();
    await page.getByText('Informe a quilometragem atual.').waitFor();
    await testId('vehicle-plate').fill('ZZ-12345');
    await button('Salvar veículo').click();
    await page.getByText(/Placa inválida/).waitFor();
  }],
  ['cadastra carro pelo catálogo, com placa e foto comprimida', async () => {
    await page.getByRole('radio', { name: 'Carro' }).click();
    await pickFromSelect('vehicle-brand', 'volks', 'Volkswagen');
    await pickFromSelect('vehicle-model', 'go', 'Gol');
    await testId('vehicle-year').fill('2020');
    await testId('vehicle-plate').fill(plate);
    await testId('vehicle-odometer').fill('25000');
    await page.getByRole('radio', { name: 'Pessoal' }).click();
    const chooser = page.waitForEvent('filechooser');
    await button('Escolher foto').click();
    await (await chooser).setFiles(fixture);
    await imageLoaded('Foto do veículo');
    await button('Salvar veículo').click();
    await page.waitForURL(/\/vehicles\/[0-9a-f-]{36}$/);
    await page.getByTestId('vehicle-title').getByText('Volkswagen Gol').waitFor();
    await testId('vehicle-km').getByText('25.000 km').waitFor();
    await page.getByText(plate, { exact: true }).waitFor();
    await imageLoaded('Foto de Volkswagen Gol');
    const files = await photoListing();
    assert.equal(files.length, 1, 'uma foto no Storage');
    assert.ok(files[0].size <= 150 * 1024, `foto comprimida (${files[0].size} bytes)`);
  }],
  ['cadastra veículo "Outros" com marca e modelo manuais', async () => {
    await page.goto(base + '/vehicles/new');
    await page.getByRole('radio', { name: 'Outros' }).click();
    await testId('vehicle-other-type').fill('Quadriciclo');
    await testId('vehicle-brand').click();
    await testId('vehicle-brand-manual').click();
    await testId('vehicle-custom-brand').fill('Marca Fictícia');
    await testId('vehicle-custom-model').fill('Modelo Fictício');
    await testId('vehicle-year').fill('2018');
    await testId('vehicle-odometer').fill('0');
    await button('Salvar veículo').click();
    await page.getByTestId('vehicle-title').getByText('Marca Fictícia Modelo Fictício').waitFor();
    await page.getByText('Marca ou modelo informados por você.').waitFor();
  }],
  ['garagem mostra os dois veículos; recarregar mantém tudo', async () => {
    await page.goto(base + '/garage');
    await page.getByText('2 veículos cadastrados').waitFor();
    await page.reload();
    await page.getByText('2 veículos cadastrados').waitFor();
    await page.getByText('Quadriciclo', { exact: true }).waitFor();
    await imageLoaded('Foto do veículo');
  }],
  ['quilometragem: menor é recusada com a mensagem padrão, maior é aceita', async () => {
    await page.getByRole('button', { name: /^Volkswagen Gol/ }).click();
    await button('Atualizar quilometragem').click();
    await testId('odometer-input').fill('24000');
    await button('Salvar quilometragem').click();
    await page.getByText(/Quilometragem inválida.*25\.000 km/).waitFor();
    await testId('odometer-input').fill('26000');
    await button('Salvar quilometragem').click();
    await page.getByTestId('vehicle-km').getByText('26.000 km').waitFor();
  }],
  ['edita ano/modelo e uso', async () => {
    await button('Editar veículo').click();
    await page.waitForURL('**/edit');
    await testId('vehicle-model-year').fill('2021');
    await page.getByRole('radio', { name: 'Profissional' }).click();
    await button('Salvar alterações').click();
    await page.waitForURL(/\/vehicles\/[0-9a-f-]{36}$/);
    await page.getByText('2020/2021', { exact: true }).waitFor();
    await page.getByText('Profissional', { exact: true }).last().waitFor();
  }],
  ['exclui com confirmação e remove a foto do Storage', async () => {
    await page.getByRole('button', { name: 'Excluir veículo' }).click();
    await page.getByText(/Serão removidos também: 0 manutenções, 0 lembretes, 1 foto ou nota fiscal/).waitFor();
    await button('Cancelar').click();
    await page.getByRole('button', { name: 'Excluir veículo' }).click();
    await button('Excluir definitivamente').click();
    await page.waitForURL('**/garage');
    await page.getByText('1 veículo cadastrado').waitFor();
    assert.deepEqual(await photoListing(), [], 'foto apagada do Storage');
  }],
];

await runSteps(session, steps, { title: 'Todos os testes E2E da Garagem passaram.', ignoreConsole: [/status of 400/] });
