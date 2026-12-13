import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter no mínimo 8 caracteres')
  .max(72, 'A senha deve ter no máximo 72 caracteres');

export const loginSchema = z.object({
  email: z.string().trim().email('E-mail inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
});

export const verifyTwoFactorSchema = z.object({
  challengeId: z.string().trim().min(1, 'challengeId é obrigatório'),
  code: z.string().regex(/^\d{6}$/, 'O código deve conter exatamente 6 dígitos numéricos'),
});

export const attemptsQuerySchema = z.object({
  email: z.string().trim().optional(),
  status: z
    .enum(['INVALID_CREDENTIALS', 'CODE_SENT', 'INVALID_CODE', 'EXPIRED', 'BLOCKED', 'SUCCESS'])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});