import {
  changePasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  verifyEmailSchema,
} from '@/schemas/auth';

const firstMessage = (result: { success: boolean; error?: { issues: { message: string; path: PropertyKey[] }[] } }, path: string) =>
  result.error?.issues.find((i) => i.path.join('.') === path)?.message;

const validSignup = {
  fullName: 'Pessoa Teste',
  email: 'pessoa.teste@example.com',
  password: 'senha-forte-1',
  confirmPassword: 'senha-forte-1',
  acceptTerms: true,
  acceptPrivacy: true,
  acceptMarketing: false,
};

describe('signupSchema', () => {
  it('aceita cadastro válido com marketing recusado', () => {
    expect(signupSchema.safeParse(validSignup).success).toBe(true);
  });

  it('exige Termos e Privacidade, com mensagens em português', () => {
    const result = signupSchema.safeParse({ ...validSignup, acceptTerms: false, acceptPrivacy: false });
    expect(result.success).toBe(false);
    expect(firstMessage(result, 'acceptTerms')).toBe('É preciso aceitar os Termos de Uso.');
    expect(firstMessage(result, 'acceptPrivacy')).toBe('É preciso aceitar a Política de Privacidade.');
  });

  it('marketing é opcional (aceito ou não, o cadastro passa)', () => {
    expect(signupSchema.safeParse({ ...validSignup, acceptMarketing: true }).success).toBe(true);
  });

  it('confere a confirmação da senha', () => {
    const result = signupSchema.safeParse({ ...validSignup, confirmPassword: 'outra-senha' });
    expect(firstMessage(result, 'confirmPassword')).toBe('As senhas não conferem.');
  });

  it('valida senha mínima, e-mail e nome', () => {
    const result = signupSchema.safeParse({ ...validSignup, fullName: 'A', email: 'x', password: '123', confirmPassword: '123' });
    expect(firstMessage(result, 'password')).toBe('A senha precisa ter pelo menos 8 caracteres.');
    expect(firstMessage(result, 'email')).toBe('E-mail inválido.');
    expect(firstMessage(result, 'fullName')).toBe('Informe seu nome completo.');
  });
});

describe('demais esquemas', () => {
  it('login exige e-mail e senha', () => {
    const result = loginSchema.safeParse({ email: '', password: '' });
    expect(firstMessage(result, 'email')).toBe('Informe seu e-mail.');
    expect(firstMessage(result, 'password')).toBe('Informe sua senha.');
  });

  it('código de verificação tem exatamente 6 dígitos', () => {
    expect(verifyEmailSchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(verifyEmailSchema.safeParse({ code: ' 123456 ' }).success).toBe(true);
    expect(verifyEmailSchema.safeParse({ code: '12345' }).success).toBe(false);
    expect(verifyEmailSchema.safeParse({ code: '12a456' }).success).toBe(false);
  });

  it('nova senha por código exige confirmação', () => {
    const base = { email: 'pessoa.teste@example.com', code: '123456', password: 'nova-senha-1', confirmPassword: 'nova-senha-1' };
    expect(resetPasswordSchema.safeParse(base).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ ...base, confirmPassword: 'x' }).success).toBe(false);
  });

  it('alterar senha exige senha nova diferente da atual', () => {
    const result = changePasswordSchema.safeParse({ currentPassword: 'mesma-senha', password: 'mesma-senha', confirmPassword: 'mesma-senha' });
    expect(firstMessage(result, 'password')).toBe('A nova senha precisa ser diferente da atual.');
  });
});
