/// <reference types="node" />
/**
 * Etapa 3 — Auth, perfil, consentimentos e exportação, pelos serviços do app
 * contra o Supabase LOCAL (Docker). Os e-mails (código de recuperação) são
 * lidos no mailpit local. Só usuários @example.test e dados sintéticos.
 */
import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

import { legalVersions } from '@/config/legal';
import { createAuthService } from '@/services/auth/authService';
import { createConsentService } from '@/services/consents/consentService';
import { createExportService } from '@/services/export/exportService';
import { createProfileService } from '@/services/profile/profileService';
import type { Database } from '@/types/database';

import { fakePlates } from '../utils/fakePlate';

interface LocalStack {
  API_URL: string;
  ANON_KEY: string;
  SERVICE_ROLE_KEY: string;
  INBUCKET_URL?: string;
  MAILPIT_URL?: string;
}

function readLocalStack(): LocalStack {
  const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const status = JSON.parse(raw.slice(raw.indexOf('{'))) as LocalStack;
  for (const url of [status.API_URL, mailUrl(status)]) {
    const host = new URL(url).hostname;
    if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`Só roda no Supabase local (recebido: ${host}).`);
  }
  return status;
}
function mailUrl(s: LocalStack) {
  return s.MAILPIT_URL ?? s.INBUCKET_URL ?? 'http://127.0.0.1:54324';
}

const stack = readLocalStack();
const MAIL = mailUrl(stack);
const newClient = () =>
  createClient<Database>(stack.API_URL, stack.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = createClient<Database>(stack.API_URL, stack.SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const email = (label: string) => `auth-${label}-${runId}@example.test`;
const PASSWORD = `Senha-ficticia-${runId}`;

function services() {
  const client = newClient();
  return {
    client,
    auth: createAuthService(client),
    profile: createProfileService(client),
    consents: createConsentService(client),
    export: createExportService(client),
  };
}

const signupInput = (label: string, marketing = false) => ({
  fullName: `Pessoa Fictícia ${label}`,
  email: email(label),
  password: PASSWORD,
  acceptTerms: true,
  acceptPrivacy: true,
  acceptMarketing: marketing,
});

async function userId(client: ReturnType<typeof newClient>) {
  const { data } = await client.auth.getUser();
  return data.user!.id;
}

/** Código de 6 dígitos do e-mail mais recente para o endereço (mailpit local). */
async function latestCode(to: string, after: number): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=5`);
    const list = (await res.json()) as { messages: { ID: string; Created: string }[] };
    const fresh = list.messages.find((m) => new Date(m.Created).getTime() >= after - 1000);
    if (fresh) {
      const msg = (await (await fetch(`${MAIL}/api/v1/message/${fresh.ID}`)).json()) as { Text: string; HTML: string };
      const code = /\b(\d{6})\b/.exec(msg.Text || msg.HTML)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Nenhum código recebido para ${to}`);
}

describe('cadastro e consentimentos', () => {
  it('cadastro grava perfil e consentimentos com versão e horário do servidor', async () => {
    const s = services();
    const before = Date.now();
    await expect(s.auth.signUp(signupInput('consent', true))).resolves.toEqual({ status: 'signedIn' });
    const current = await s.consents.current();
    const byType = Object.fromEntries(current.map((c) => [c.consent_type, c]));
    expect(byType.terms_of_use).toMatchObject({ accepted: true, document_version: legalVersions.termsOfUse });
    expect(byType.privacy_policy).toMatchObject({ accepted: true, document_version: legalVersions.privacyPolicy });
    expect(byType.marketing).toMatchObject({ accepted: true, document_version: legalVersions.marketing });
    expect(new Date(byType.terms_of_use!.created_at).getTime()).toBeGreaterThanOrEqual(before - 5000);
    const profile = await s.profile.getProfile();
    expect(profile).toMatchObject({ fullName: 'Pessoa Fictícia consent', email: email('consent'), notificationsEnabled: true });
  });

  it('marketing recusado também fica registrado (accepted=false)', async () => {
    const s = services();
    await s.auth.signUp(signupInput('nomkt'));
    const current = await s.consents.current();
    expect(current.find((c) => c.consent_type === 'marketing')).toMatchObject({ accepted: false });
  });

  it('cadastro sem aceite é recusado pelo servidor (mesmo burlando o app)', async () => {
    const client = newClient();
    const { error } = await client.auth.signUp({
      email: email('noconsent'),
      password: PASSWORD,
      options: { data: { full_name: 'X', consents: { terms_of_use: 'v1' } } },
    });
    expect(error).not.toBeNull();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    expect(data.users.some((u) => u.email === email('noconsent'))).toBe(false);
  });

  it('o app recusa cadastro sem aceite antes de chamar o servidor', async () => {
    await expect(services().auth.signUp({ ...signupInput('appcheck'), acceptPrivacy: false })).rejects.toMatchObject({
      code: 'consent_required',
    });
  });

  it('e-mail duplicado', async () => {
    await services().auth.signUp(signupInput('dup'));
    await expect(services().auth.signUp(signupInput('dup'))).rejects.toMatchObject({ code: 'user_already_exists' });
  });
});

describe('login, OTP e senha', () => {
  beforeAll(async () => {
    await services().auth.signUp(signupInput('login'));
  });

  it('senha errada mostra mensagem em português; e-mail é normalizado', async () => {
    const s = services();
    await expect(s.auth.signIn(email('login'), 'senha-errada')).rejects.toMatchObject({
      message: 'E-mail ou senha incorretos.',
      code: 'invalid_credentials',
    });
    await expect(s.auth.signIn(`  ${email('login').toUpperCase()} `, PASSWORD)).resolves.toBeUndefined();
    await s.auth.signOut();
    expect((await s.client.auth.getSession()).data.session).toBeNull();
  });

  it('confirmação de e-mail por código de 6 dígitos (signup OTP)', async () => {
    const address = email('otp');
    const { data, error } = await admin.auth.admin.generateLink({ type: 'signup', email: address, password: PASSWORD });
    expect(error).toBeNull();
    const otp = data.properties!.email_otp;
    expect(otp).toMatch(/^\d{6}$/);
    const s = services();
    await expect(s.auth.verifySignupOtp(address, '000000')).rejects.toMatchObject({ code: expect.any(String) });
    await s.auth.verifySignupOtp(address, otp);
    expect((await s.client.auth.getSession()).data.session?.user.email).toBe(address);
  });

  it('recuperação: código lido no e-mail, nova senha funciona e a antiga não', async () => {
    const address = email('login');
    const s = services();
    // Resposta neutra para e-mail inexistente.
    await expect(s.auth.requestPasswordReset(email('nao-existe'))).resolves.toBeUndefined();
    const sentAt = Date.now();
    await s.auth.requestPasswordReset(address);
    const code = await latestCode(address, sentAt);
    await expect(s.auth.resetPasswordWithOtp(address, '000000', 'x')).rejects.toBeDefined();
    const newPassword = `Nova-${PASSWORD}`;
    await s.auth.resetPasswordWithOtp(address, code, newPassword);
    await s.auth.signOut();
    await expect(services().auth.signIn(address, PASSWORD)).rejects.toMatchObject({ code: 'invalid_credentials' });
    await expect(services().auth.signIn(address, newPassword)).resolves.toBeUndefined();
  });

  it('alterar senha exige a senha atual', async () => {
    const s = services();
    await s.auth.signUp(signupInput('change'));
    await expect(s.auth.changePassword('errada', 'Outra-senha-1')).rejects.toMatchObject({
      message: 'Senha atual incorreta.',
    });
    await s.auth.changePassword(PASSWORD, 'Outra-senha-1');
    await expect(services().auth.signIn(email('change'), 'Outra-senha-1')).resolves.toBeUndefined();
  });
});

describe('perfil, marketing e exportação', () => {
  it('edita nome e preferência de notificação; e-mail não é editável pela API', async () => {
    const s = services();
    await s.auth.signUp(signupInput('profile'));
    const id = await userId(s.client);
    await s.profile.updateName(id, 'Nome Corrigido');
    await s.profile.setNotificationsEnabled(id, false);
    expect(await s.profile.getProfile()).toMatchObject({ fullName: 'Nome Corrigido', notificationsEnabled: false });
    const { error } = await s.client.from('profiles').update({ email: 'outro@example.test' } as never).eq('id', id);
    expect(error).not.toBeNull();
  });

  it('revogar marketing cria novo registro; o histórico preserva o anterior', async () => {
    const s = services();
    await s.auth.signUp(signupInput('revoke', true));
    const id = await userId(s.client);
    await s.consents.setMarketing(id, false);
    const current = await s.consents.current();
    expect(current.find((c) => c.consent_type === 'marketing')?.accepted).toBe(false);
    const history = (await s.consents.history()).filter((c) => c.consent_type === 'marketing');
    expect(history.map((c) => c.accepted)).toEqual([false, true]);
    // Registros nunca são editados nem apagados pelo usuário.
    const { data: updated } = await s.client.from('user_consents').update({ accepted: true }).eq('user_id', id).select();
    expect(updated ?? []).toHaveLength(0);
  });

  it('aceitar versões vigentes libera conta criada fora do app (sem consentimentos)', async () => {
    const address = email('admin-created');
    await admin.auth.admin.createUser({ email: address, password: PASSWORD, email_confirm: true });
    const s = services();
    await s.auth.signIn(address, PASSWORD);
    expect(await s.consents.current()).toHaveLength(0);
    await s.consents.acceptCurrentDocuments(await userId(s.client));
    const types = (await s.consents.current()).filter((c) => c.accepted).map((c) => c.consent_type).sort();
    expect(types).toEqual(['privacy_policy', 'terms_of_use']);
  });

  it('exportação traz os dados do usuário e nada de outro usuário', async () => {
    const owner = services();
    const other = services();
    await owner.auth.signUp(signupInput('export-owner'));
    await other.auth.signUp(signupInput('export-other'));
    const { data: type } = await owner.client.from('vehicle_types').select('id').eq('code', 'car').single();
    const [plateA, plateB] = fakePlates(2, Number(runId.slice(-6)) + 7).map((p) => p.value);
    for (const [s, plate] of [
      [owner, plateA],
      [other, plateB],
    ] as const) {
      const { error } = await s.client.rpc('create_vehicle', {
        p_vehicle_type_id: type!.id,
        p_custom_brand: 'Marca Fictícia',
        p_custom_model: 'Modelo Fictício',
        p_manufacture_year: 2020,
        p_license_plate: plate!,
        p_current_odometer: 1000,
      });
      expect(error).toBeNull();
    }
    const ownerId = await userId(owner.client);
    const result = await owner.export.build('1.0.0');
    expect(result.counts.profile).toBe(1);
    expect(result.counts.consents).toBeGreaterThanOrEqual(3);
    expect(result.counts.vehicles).toBe(1);
    expect(result.counts.odometer_readings).toBe(1);
    const json = JSON.stringify(result);
    expect(json).toContain(plateA!);
    expect(json).not.toContain(plateB!);
    expect(json).not.toContain(email('export-other'));
    for (const rows of Object.values(result.data)) {
      for (const row of rows) {
        const owner_ = (row.user_id ?? row.id) as string;
        expect(owner_).toBe(ownerId);
      }
    }
    expect(json).not.toMatch(/password|access_token|refresh_token/);
  });
});
