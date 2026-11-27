import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Ingresa tu correo electrónico.')
    .email('Ingresa un correo electrónico válido.'),
  password: z.string().min(1, 'Ingresa tu contraseña.').max(256),
  secondFactor: z.string().trim().max(64).optional(),
});

export type LoginCredentials = z.infer<typeof loginSchema>;
