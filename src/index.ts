import 'dotenv/config';
import express from 'express';
import { createClient } from 'redis';
import { z } from 'zod';
import type { EmailSender } from './application/ports/EmailSender.js';
import { RegisterUser } from './application/commands/RegisterUser.js';
import { VerifyUser } from './application/commands/VerifyUser.js';
import { LoginUseCase } from './application/commands/LoginUseCase.js';
import { VerifyTwoFactorUseCase } from './application/commands/VerifyTwoFactorUseCase.js';
import { ListUsers } from './application/queries/ListUsers.js';
import { GetMeQuery } from './application/queries/GetMeQuery.js';
import { ListLoginAttemptsQuery } from './application/queries/ListLoginAttemptsQuery.js';
import { InMemoryDatabase } from './adapters/memory/InMemoryDatabase.js';
import { InMemoryUserRepository } from './adapters/memory/InMemoryUserRepository.js';
import { InMemoryUserQueries } from './adapters/memory/InMemoryUserQueries.js';
import { InMemoryLoginAttemptStore } from './adapters/memory/InMemoryLoginAttemptStore.js';
import { BcryptPasswordHasher } from './adapters/security/BcryptPasswordHasher.js';
import { SystemClock } from './adapters/time/SystemClock.js';
import { RedisTwoFactorChallengeStore } from './adapters/redis/RedisTwoFactorChallengeStore.js';
import { RedisSessionStore } from './adapters/redis/RedisSessionStore.js';
import { RandomCodeGenerator } from './adapters/code/RandomCodeGenerator.js';
import { ConsoleEmailSender } from './adapters/email/ConsoleEmailSender.js';
import { NodemailerEmailSender } from './adapters/email/NodemailerEmailSender.js';
import { createUserRoutes } from './adapters/http/userRoutes.js';
import { createAuthRoutes } from './adapters/http/authRoutes.js';
import { errorHandler } from './adapters/http/errorHandler.js';
import { loadConfig, type AppConfig } from './config.js';

z.config(z.locales.pt());

const config = loadConfig(process.env);

function createEmailSender(email: AppConfig['email']): EmailSender {
  if (email.strategy === 'nodemailer') {
    return new NodemailerEmailSender(email.smtp);
  }
  return new ConsoleEmailSender();
}

async function bootstrap() {
  const redisClient = createClient({ url: config.redis.url });
  redisClient.on('error', (err) => {
    console.error('Erro no cliente Redis:', err.message);
  });
  await redisClient.connect();

  const db = new InMemoryDatabase();
  const userRepository = new InMemoryUserRepository(db);
  const userQueries = new InMemoryUserQueries(db);
  const attemptStore = new InMemoryLoginAttemptStore(db);

  const passwordHasher = new BcryptPasswordHasher();
  const clock = new SystemClock();
  const codeGenerator = new RandomCodeGenerator();
  const emailSender = createEmailSender(config.email);

  const challengeStore = new RedisTwoFactorChallengeStore(redisClient, clock);
  const sessionStore = new RedisSessionStore(redisClient, clock);

  const registerUser = new RegisterUser(userRepository, emailSender, codeGenerator, passwordHasher);
  const verifyUser = new VerifyUser(userRepository);
  const loginUseCase = new LoginUseCase(
    userRepository,
    passwordHasher,
    codeGenerator,
    emailSender,
    challengeStore,
    attemptStore,
    clock,
    config.redis.twoFactorTtlSeconds,
  );
  const verifyTwoFactorUseCase = new VerifyTwoFactorUseCase(
    userRepository,
    challengeStore,
    sessionStore,
    attemptStore,
    clock,
    config.redis.sessionTtlSeconds,
    config.redis.maxCodeAttempts,
  );

  const listUsers = new ListUsers(userQueries);
  const getMeQuery = new GetMeQuery(sessionStore, userQueries);
  const listLoginAttemptsQuery = new ListLoginAttemptsQuery(attemptStore);

  const app = express();
  app.use(express.json());
  app.use('/users', createUserRoutes({ registerUser, verifyUser, listUsers }));
  app.use('/', createAuthRoutes({ loginUseCase, verifyTwoFactorUseCase, getMeQuery, listLoginAttemptsQuery }));
  app.use(errorHandler);

  app.listen(config.port, () => {
    console.log(`Cadastro rodando em http://localhost:${config.port} (e-mail: ${emailSender.constructor.name})`);
  });
}

bootstrap().catch((err) => {
  console.error('Falha ao iniciar aplicação:', err.message);
  process.exit(1);
});