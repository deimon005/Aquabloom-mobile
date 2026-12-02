import { z } from 'zod';

const secondFactorSchema = z
  .string()
  .trim()
  .min(6, 'Ingresa un código de verificación de al menos 6 caracteres.')
  .max(64, 'El código de verificación no puede superar los 64 caracteres.');

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Ingresa tu correo electrónico.')
    .email('Ingresa un correo electrónico válido.'),
  password: z.string().min(1, 'Ingresa tu contraseña.'),
});

export const loginWithSecondFactorSchema = loginSchema.extend({
  secondFactor: secondFactorSchema,
});

export const loginFormSchema = loginSchema.extend({ secondFactor: z.string() });

export type LoginCredentials = z.infer<typeof loginSchema> & {
  secondFactor?: string;
};
