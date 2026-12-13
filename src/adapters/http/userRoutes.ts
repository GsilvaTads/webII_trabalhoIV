import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { DomainError } from '../../domain/errors.js';
import type { RegisterUser } from '../../application/commands/RegisterUser.js';
import type { VerifyUser } from '../../application/commands/VerifyUser.js';
import type { ListUsers } from '../../application/queries/ListUsers.js';
import { passwordSchema } from './authSchemas.js';

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'O nome deve ter pelo menos 2 caracteres'),
  email: z.string().trim().email('E-mail inválido'),
  password: passwordSchema,
});

const verifyUserSchema = z.object({
  email: z.string().trim().email('E-mail inválido'),
  code: z.string().trim().min(1, 'Código de verificação é obrigatório'),
});

export function createUserRoutes(deps: {
  registerUser: RegisterUser;
  verifyUser: VerifyUser;
  listUsers: ListUsers;
}) {
  const router = Router();

  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() });
      }
      const created = await deps.registerUser.execute(parsed.data);
      return res.status(201).json(created);
    } catch (err) {
      if (err instanceof DomainError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/verify', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = verifyUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() });
      }
      const verified = await deps.verifyUser.execute(parsed.data);
      return res.status(200).json(verified);
    } catch (err) {
      if (err instanceof DomainError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const users = await deps.listUsers.execute();
      return res.status(200).json(users);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}