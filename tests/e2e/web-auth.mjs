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
import { readFileSync } from 'node:fs';

import { adminClient, buildForLocal, latestCode as mailCode, openBrowser, readLocalStack, runSteps } from './local-e2e.mjs';

const stack = readLocalStack();
buildForLocal(stack);
const admin = adminClient(stack);
const session = await openBrowser(stack);
const { base, page } = session;
const runId = `${Date.now()}`;
const user = { name: 'Pessoa Fictícia E2E', email: `e2e-${runId}@example.test`, password: `Senha-ficticia-${runId}` };
const latestCode = (to, after) => mailCode(stack, to, after);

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

// Senha errada gera 400 esperado no console do navegador.
await runSteps(session, steps, { title: 'Todos os testes E2E de Auth e perfil passaram.', ignoreConsole: [/status of 400/] });
