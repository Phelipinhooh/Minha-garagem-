#!/usr/bin/env node
/**
 * Configura o Auth de HOMOLOGAÇÃO pela Management API: confirmação de e-mail
 * desligada (D2), OTP de 6 dígitos, URLs do site e modelos pt-BR de
 * supabase/templates. Padrão = dry-run (mostra só o que mudaria); --apply grava.
 * Idempotente: só envia campos diferentes.
 *
 * Modelos pt-BR: só com --with-templates (exige SMTP próprio, ex.: Resend).
 * Limite conhecido: o SMTP embutido do Supabase Free envia poucos e-mails por
 * hora; o limite só sobe com SMTP próprio (Resend, depois, com aviso).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { projectRef, request } from './lib/management-api.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apply = process.argv.includes('--apply');
const siteUrl = process.env.SITE_URL ?? 'https://minha-garagem.expo.app';
const tpl = (name) => readFileSync(path.join(root, 'supabase/templates', name), 'utf8');

const desired = {
  mailer_autoconfirm: true,
  mailer_otp_length: 6,
  site_url: siteUrl,
  uri_allow_list: siteUrl,
  password_min_length: 8,
  mailer_subjects_confirmation: 'Minha Garagem: seu código de confirmação',
  mailer_subjects_recovery: 'Minha Garagem: código para redefinir a senha',
  mailer_subjects_email_change: 'Minha Garagem: confirme o novo e-mail',
  mailer_templates_confirmation_content: tpl('confirmation.html'),
  mailer_templates_recovery_content: tpl('recovery.html'),
  mailer_templates_email_change_content: tpl('email_change.html'),
};

const path_ = `/v1/projects/${projectRef()}/config/auth`;
const current = request('GET', path_);
// Modelos/assuntos de e-mail exigem SMTP próprio (o plano Free com o provedor padrão recusa: entitlement_required).
const withTemplates = process.argv.includes('--with-templates');
const diff = Object.fromEntries(
  Object.entries(desired).filter(([k, v]) => (withTemplates || !/^mailer_(templates|subjects)_/.test(k)) && current[k] !== v),
);
const keys = Object.keys(diff);
if (!keys.length) {
  console.log('Auth já está como o esperado: nada a mudar.');
  process.exit(0);
}
console.log(`Campos a mudar (${keys.length}): ${keys.join(', ')}`);
if (!apply) {
  console.log('Dry-run: nada foi gravado. Use --apply.');
  process.exit(0);
}
request('PATCH', path_, diff);
const after = request('GET', path_);
const still = keys.filter((k) => after[k] !== desired[k]);
if (still.length) {
  console.error(`Não refletiram: ${still.join(', ')}`);
  process.exit(1);
}
console.log('Auth configurado e conferido.');
