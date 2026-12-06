import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Informe seu e-mail.').email('E-mail inválido.'),
  password: z.string().min(8, 'A senha tem pelo menos 8 caracteres.'),
});

export type LoginInput = z.infer<typeof loginSchema>;
