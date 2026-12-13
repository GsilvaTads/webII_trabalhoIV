import { z } from 'zod';
import type { SmtpConfig } from './adapters/email/NodemailerEmailSender.js';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3009),
  EMAIL_STRATEGY: z.enum(['console', 'nodemailer']).default('console'),
  REDIS_URL: z.string().trim().min(1, 'REDIS_URL é obrigatória').default('redis://localhost:6379'),
  TWO_FACTOR_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive('TWO_FACTOR_TTL_SECONDS deve ser um inteiro positivo')
    .default(60),
  SESSION_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive('SESSION_TTL_SECONDS deve ser um inteiro positivo')
    .default(1800),
  MAX_CODE_ATTEMPTS: z.coerce
    .number()
    .int()
    .positive('MAX_CODE_ATTEMPTS deve ser um inteiro positivo')
    .default(5),
});

const smtpSchema = z
  .object({
    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z.stringbool().default(false),
    SMTP_USER: z.string().min(1),
    SMTP_PASS: z.string().min(1),
    EMAIL_FROM: z.string().min(1).default('Cadastro <no-reply@example.com>'),
  })
  .transform((env): SmtpConfig => ({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.EMAIL_FROM,
  }));

export type AppConfig = {
  port: number;
  email: { strategy: 'console' } | { strategy: 'nodemailer'; smtp: SmtpConfig };
  redis: {
    url: string;
    twoFactorTtlSeconds: number;
    sessionTtlSeconds: number;
    maxCodeAttempts: number;
  };
};

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const base = parseOrExit(envSchema, env);
  const redis = {
    url: base.REDIS_URL,
    twoFactorTtlSeconds: base.TWO_FACTOR_TTL_SECONDS,
    sessionTtlSeconds: base.SESSION_TTL_SECONDS,
    maxCodeAttempts: base.MAX_CODE_ATTEMPTS,
  };

  if (base.EMAIL_STRATEGY === 'nodemailer') {
    return { port: base.PORT, email: { strategy: 'nodemailer', smtp: parseOrExit(smtpSchema, env) }, redis };
  }
  return { port: base.PORT, email: { strategy: 'console' }, redis };
}

function parseOrExit<T extends z.ZodType>(schema: T, env: NodeJS.ProcessEnv): z.output<T> {
  const result = schema.safeParse(env);
  if (!result.success) {
    console.error(`Configuração inválida no .env:\n${z.prettifyError(result.error)}`);
    process.exit(1);
  }
  return result.data;
}