import { z } from 'zod';

/** Validações de autenticação e perfil (seção 18), com mensagens em português. */
const email = z.string().trim().min(1, 'Informe seu e-mail.').email('E-mail inválido.');
const password = z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.').max(72, 'A senha pode ter no máximo 72 caracteres.');
const fullName = z
  .string()
  .trim()
  .min(2, 'Informe seu nome completo.')
  .max(120, 'O nome pode ter no máximo 120 caracteres.');
const otp = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Informe o código de 6 dígitos enviado por e-mail.');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Informe sua senha.'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    fullName,
    email,
    password,
    confirmPassword: z.string().min(1, 'Confirme a senha.'),
    acceptTerms: z.boolean().refine((v) => v, 'É preciso aceitar os Termos de Uso.'),
    acceptPrivacy: z.boolean().refine((v) => v, 'É preciso aceitar a Política de Privacidade.'),
    // Marketing: separado e opcional (nunca condiciona o uso do app).
    acceptMarketing: z.boolean(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não conferem.',
  });
export type SignupInput = z.infer<typeof signupSchema>;

export const verifyEmailSchema = z.object({ code: otp });
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    email,
    code: otp,
    password,
    confirmPassword: z.string().min(1, 'Confirme a nova senha.'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não conferem.',
  });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.'),
    password,
    confirmPassword: z.string().min(1, 'Confirme a nova senha.'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não conferem.',
  })
  .refine((v) => v.password !== v.currentPassword, {
    path: ['password'],
    message: 'A nova senha precisa ser diferente da atual.',
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const profileNameSchema = z.object({ fullName });
export type ProfileNameInput = z.infer<typeof profileNameSchema>;
