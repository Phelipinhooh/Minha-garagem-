/**
 * Autenticação (seções 7.2, 7.3, 7.6 + D3 OTP de 6 dígitos + D12 só e-mail).
 * Recebe o cliente por parâmetro: o app usa getSupabase(); os testes de
 * integração usam um cliente do Supabase local.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { legalVersions } from '@/config/legal';
import { AppError, throwIfError } from '@/services/errors';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

export interface SignUpInput {
  fullName: string;
  email: string;
  password: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  acceptMarketing: boolean;
}

export type SignUpResult =
  /** Conta criada e já autenticada (confirmação de e-mail desligada). */
  | { status: 'signedIn' }
  /** Conta criada; falta confirmar o e-mail com o código de 6 dígitos. */
  | { status: 'confirmEmail'; email: string };

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function createAuthService(client: Client) {
  return {
    async signUp(input: SignUpInput): Promise<SignUpResult> {
      if (!input.acceptTerms || !input.acceptPrivacy) {
        throw new AppError('Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.', 'consent_required');
      }
      const email = normalizeEmail(input.email);
      const { data, error } = await client.auth.signUp({
        email,
        password: input.password,
        options: {
          // O gatilho handle_new_user grava os consentimentos com data/hora do servidor.
          data: {
            full_name: input.fullName.trim(),
            consents: {
              terms_of_use: legalVersions.termsOfUse,
              privacy_policy: legalVersions.privacyPolicy,
              marketing: input.acceptMarketing,
              marketing_version: legalVersions.marketing,
            },
          },
        },
      });
      throwIfError(error);
      // Com confirmação ligada, o Auth não revela se o e-mail já existe:
      // devolve um usuário sem identidades. Tratamos como e-mail já cadastrado.
      if (data.user && data.user.identities?.length === 0) {
        throw new AppError('Já existe uma conta com este e-mail. Entre ou recupere sua senha.', 'user_already_exists');
      }
      return data.session ? { status: 'signedIn' } : { status: 'confirmEmail', email };
    },

    async signIn(email: string, password: string): Promise<void> {
      const { error } = await client.auth.signInWithPassword({ email: normalizeEmail(email), password });
      throwIfError(error);
    },

    async signOut(): Promise<void> {
      // scope 'local': encerra a sessão deste aparelho mesmo sem rede.
      const { error } = await client.auth.signOut({ scope: 'local' });
      throwIfError(error);
    },

    async verifySignupOtp(email: string, token: string): Promise<void> {
      const { error } = await client.auth.verifyOtp({ email: normalizeEmail(email), token: token.trim(), type: 'signup' });
      throwIfError(error);
    },

    async resendSignupOtp(email: string): Promise<void> {
      const { error } = await client.auth.resend({ type: 'signup', email: normalizeEmail(email) });
      throwIfError(error);
    },

    /**
     * Envia o código de recuperação. A resposta é sempre neutra para não
     * revelar se o e-mail tem conta; só limite de envio vira erro visível.
     */
    async requestPasswordReset(email: string): Promise<void> {
      const { error } = await client.auth.resetPasswordForEmail(normalizeEmail(email));
      if (error && (error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit')) {
        throwIfError(error);
      }
    },

    /** Valida o código de recuperação e grava a nova senha. Termina autenticado. */
    async resetPasswordWithOtp(email: string, token: string, newPassword: string): Promise<void> {
      const { error } = await client.auth.verifyOtp({ email: normalizeEmail(email), token: token.trim(), type: 'recovery' });
      throwIfError(error);
      const { error: updateError } = await client.auth.updateUser({ password: newPassword });
      throwIfError(updateError);
    },

    /** Troca de senha com confirmação da senha atual (reautenticação). */
    async changePassword(currentPassword: string, newPassword: string): Promise<void> {
      const { data } = await client.auth.getUser();
      const email = data.user?.email;
      if (!email) throw new AppError('Sua sessão expirou. Entre novamente.', 'session_not_found');
      const { error: reauthError } = await client.auth.signInWithPassword({ email, password: currentPassword });
      if (reauthError) {
        throw new AppError(
          reauthError.code === 'invalid_credentials' ? 'Senha atual incorreta.' : 'Não foi possível confirmar a senha atual.',
          'invalid_current_password',
        );
      }
      const { error } = await client.auth.updateUser({ password: newPassword });
      throwIfError(error);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
