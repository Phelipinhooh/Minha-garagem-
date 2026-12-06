/**
 * Tradução de erros do Supabase (Auth e banco) para mensagens em português.
 *
 * - Auth: pelo `code` estável do supabase-js (AuthError.code).
 * - Banco: as RPCs e gatilhos já lançam a mensagem em português (SQLSTATE
 *   P0001) com um código no `hint`; essa mensagem é exibida como veio.
 * - Qualquer outro erro vira uma mensagem genérica, sem detalhes técnicos.
 */
export class AppError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  user_already_exists: 'Já existe uma conta com este e-mail. Entre ou recupere sua senha.',
  email_exists: 'Já existe uma conta com este e-mail. Entre ou recupere sua senha.',
  email_not_confirmed: 'Confirme seu e-mail com o código que enviamos antes de entrar.',
  weak_password: 'Senha fraca. Use pelo menos 8 caracteres.',
  same_password: 'A nova senha precisa ser diferente da atual.',
  otp_expired: 'Código inválido ou expirado. Peça um novo código.',
  over_email_send_rate_limit: 'Muitos envios de e-mail em pouco tempo. Aguarde alguns minutos e tente de novo.',
  over_request_rate_limit: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.',
  signup_disabled: 'Novos cadastros estão temporariamente desativados.',
  email_address_invalid: 'E-mail inválido.',
  validation_failed: 'Confira os dados informados.',
  session_not_found: 'Sua sessão expirou. Entre novamente.',
  user_not_found: 'Conta não encontrada.',
  reauthentication_needed: 'Por segurança, entre novamente para concluir esta alteração.',
};

export const GENERIC_ERROR = 'Não foi possível concluir agora. Verifique sua conexão e tente novamente.';

interface ErrorLike {
  name?: string;
  message?: string;
  code?: string;
  hint?: string | null;
  status?: number;
  __isAuthError?: boolean;
}

/** Converte qualquer erro do Supabase em AppError com mensagem amigável. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const e = (error ?? {}) as ErrorLike;

  // Erro de regra do banco: mensagem já em português, código no hint.
  if (e.code === 'P0001' && e.message) return new AppError(e.message, e.hint ?? 'business_rule');

  const isAuth = e.__isAuthError === true || (e.name ?? '').startsWith('Auth');
  if (isAuth) {
    const known = e.code ? AUTH_MESSAGES[e.code] : undefined;
    if (known) return new AppError(known, e.code ?? 'auth_error');
    // Falha no gatilho de cadastro (ex.: sem aceite dos documentos).
    if ((e.message ?? '').toLowerCase().includes('database error saving new user')) {
      return new AppError('Não foi possível criar a conta. Confira os aceites e tente novamente.', 'signup_failed');
    }
    if (e.name === 'AuthRetryableFetchError' || e.status === 0) return new AppError(GENERIC_ERROR, 'network');
    return new AppError(GENERIC_ERROR, e.code ?? 'auth_error');
  }

  if (e.code === '42501') return new AppError('Você não tem permissão para esta ação.', 'forbidden');
  return new AppError(GENERIC_ERROR, e.code ?? 'unknown');
}

/** Lança o erro traduzido quando a resposta do Supabase trouxer erro. */
export function throwIfError(error: unknown): void {
  if (error) throw toAppError(error);
}

/** Mensagem pronta para exibir. */
export function errorMessage(error: unknown): string {
  return toAppError(error).message;
}
