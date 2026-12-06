import { AppError, GENERIC_ERROR, errorMessage, toAppError } from '@/services/errors';

const authError = (code: string, message = 'x', name = 'AuthApiError') => ({ __isAuthError: true, name, code, message, status: 400 });

describe('toAppError', () => {
  it('traduz códigos do Auth para português', () => {
    expect(errorMessage(authError('invalid_credentials'))).toBe('E-mail ou senha incorretos.');
    expect(toAppError(authError('user_already_exists')).code).toBe('user_already_exists');
    expect(errorMessage(authError('otp_expired'))).toMatch(/Código inválido ou expirado/);
    expect(errorMessage(authError('over_email_send_rate_limit'))).toMatch(/Aguarde/);
  });

  it('erro de regra do banco (P0001) mantém a mensagem e usa o hint como código', () => {
    const error = toAppError({ code: 'P0001', message: 'Quilometragem inválida.', hint: 'odometer_not_increasing' });
    expect(error.message).toBe('Quilometragem inválida.');
    expect(error.code).toBe('odometer_not_increasing');
  });

  it('falha do gatilho de cadastro vira mensagem sobre os aceites', () => {
    const error = toAppError(authError('unexpected_failure', 'Database error saving new user'));
    expect(error.code).toBe('signup_failed');
  });

  it('erros desconhecidos e de rede não vazam detalhes técnicos', () => {
    expect(errorMessage(new Error('relation "x" does not exist'))).toBe(GENERIC_ERROR);
    expect(toAppError({ __isAuthError: true, name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 }).code).toBe('network');
    expect(errorMessage(undefined)).toBe(GENERIC_ERROR);
  });

  it('permissão negada (42501) e AppError existente', () => {
    expect(toAppError({ code: '42501', message: 'permission denied' }).code).toBe('forbidden');
    const original = new AppError('Mensagem', 'codigo');
    expect(toAppError(original)).toBe(original);
  });
});
