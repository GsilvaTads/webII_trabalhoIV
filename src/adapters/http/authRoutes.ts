import { Router, type NextFunction, type Request, type Response } from 'express';
import { DomainError } from '../../domain/errors.js';
import type { LoginUseCase } from '../../application/commands/LoginUseCase.js';
import type { VerifyTwoFactorUseCase } from '../../application/commands/VerifyTwoFactorUseCase.js';
import type { GetMeQuery } from '../../application/queries/GetMeQuery.js';
import type { ListLoginAttemptsQuery } from '../../application/queries/ListLoginAttemptsQuery.js';
import { attemptsQuerySchema, loginSchema, verifyTwoFactorSchema } from './authSchemas.js';

export function createAuthRoutes(deps: {
  loginUseCase: LoginUseCase;
  verifyTwoFactorUseCase: VerifyTwoFactorUseCase;
  getMeQuery: GetMeQuery;
  listLoginAttemptsQuery: ListLoginAttemptsQuery;
}) {
  const router = Router();

  router.post('/auth/login', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() });
      }
      const result = await deps.loginUseCase.execute(parsed.data);
      return res.status(200).json(result);
    } catch (err) {
      if (err instanceof DomainError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/auth/2fa/verify', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = verifyTwoFactorSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() });
      }
      const result = await deps.verifyTwoFactorUseCase.execute(parsed.data);
      return res.status(200).json(result);
    } catch (err) {
      if (err instanceof DomainError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.get('/me', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.header('Authorization');
      const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
      const profile = await deps.getMeQuery.execute(token);
      return res.status(200).json(profile);
    } catch (err) {
      if (err instanceof DomainError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.get('/auth/attempts', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = attemptsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Parâmetros de consulta inválidos', details: parsed.error.flatten() });
      }
      const pageData = await deps.listLoginAttemptsQuery.execute(parsed.data);
      return res.status(200).json(pageData);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}