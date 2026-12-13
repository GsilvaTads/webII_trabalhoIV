// @ts-ignore Node.js test typings are not configured in this project.
import { test } from 'node:test';
// @ts-ignore Node.js assertion typings are not configured in this project.
import assert from 'node:assert/strict';
import { RegisterUser } from '../src/application/commands/RegisterUser.js';
import { VerifyUser } from '../src/application/commands/VerifyUser.js';
import { LoginUseCase } from '../src/application/commands/LoginUseCase.js';
import { VerifyTwoFactorUseCase } from '../src/application/commands/VerifyTwoFactorUseCase.js';
import { GetMeQuery } from '../src/application/queries/GetMeQuery.js';
import { ListLoginAttemptsQuery } from '../src/application/queries/ListLoginAttemptsQuery.js';
import type { EmailSender } from '../src/application/ports/EmailSender.js';
import type { PasswordHasher } from '../src/application/ports/PasswordHasher.js';
import type {
  ConsumeChallengeResult,
  TwoFactorChallenge,
  TwoFactorChallengeStore,
} from '../src/application/ports/TwoFactorChallengeStore.js';
import type { SessionData, SessionStore } from '../src/application/ports/SessionStore.js';
import { InMemoryDatabase } from '../src/adapters/memory/InMemoryDatabase.js';
import { InMemoryUserRepository } from '../src/adapters/memory/InMemoryUserRepository.js';
import { InMemoryUserQueries } from '../src/adapters/memory/InMemoryUserQueries.js';
import { InMemoryLoginAttemptStore } from '../src/adapters/memory/InMemoryLoginAttemptStore.js';
import { FakeClock } from '../src/adapters/time/FakeClock.js';
import {
  attemptsQuerySchema,
  loginSchema,
  verifyTwoFactorSchema,
} from '../src/adapters/http/authSchemas.js';
import {
  InvalidChallengeError,
  InvalidCredentialsError,
  TooManyAttemptsError,
  UnauthorizedSessionError,
} from '../src/domain/errors.js';

const fixedCode = { generate: () => '123456' };

const fakeHasher: PasswordHasher = {
  hash: async (plain: string) => `hash:${plain}`,
  compare: async (plain: string, hashed: string) => hashed === `hash:${plain}`,
};

class SpyEmailSender implements EmailSender {
  sent: { to: string; subject: string; text: string }[] = [];

  async sendVerificationCode(to: { name: string; email: string }, code: string): Promise<void> {
    this.sent.push({
      to: to.email,
      subject: 'Verificação de cadastro',
      text: `Olá ${to.name}, seu código de verificação é ${code}.`,
    });
  }

  async sendLoginCode(to: { name: string; email: string }, code: string): Promise<void> {
    this.sent.push({
      to: to.email,
      subject: 'Código de login 2FA',
      text: `Olá ${to.name}, seu código de login é ${code}.`,
    });
  }
}

class InMemoryChallengeStore implements TwoFactorChallengeStore {
  private readonly challenges = new Map<string, TwoFactorChallenge>();
  private readonly failedAttempts = new Map<string, number>();

  constructor(private readonly clock: FakeClock) {}

  async save(challenge: TwoFactorChallenge, _ttlSeconds: number): Promise<void> {
    this.challenges.set(challenge.challengeId, challenge);
  }

  async consumeAtomic(challengeId: string): Promise<ConsumeChallengeResult> {
    const challenge = this.challenges.get(challengeId);
    if (!challenge) {
      return { status: 'NOT_FOUND_OR_EXPIRED' };
    }
    this.challenges.delete(challengeId);
    if (this.clock.nowSeconds() >= challenge.expiresAtEpochSec) {
      return { status: 'NOT_FOUND_OR_EXPIRED' };
    }
    return { status: 'FOUND', challenge };
  }

  async incrementFailedAttempts(challengeId: string, _ttlSeconds: number): Promise<number> {
    const next = (this.failedAttempts.get(challengeId) ?? 0) + 1;
    this.failedAttempts.set(challengeId, next);
    return next;
  }

  async invalidate(challengeId: string): Promise<void> {
    this.challenges.delete(challengeId);
    this.failedAttempts.delete(challengeId);
  }
}

class InMemorySessionStore implements SessionStore {
  private readonly sessions = new Map<string, SessionData>();
  private seq = 0;

  constructor(private readonly clock: FakeClock) {}

  async create(
    userId: string,
    email: string,
    ttlSeconds: number,
  ): Promise<{ token: string; expiresIn: number }> {
    this.seq += 1;
    const token = `tok_${this.seq}`;
    const expiresAtEpochSec = this.clock.nowSeconds() + ttlSeconds;
    this.sessions.set(token, { token, userId, email, expiresAtEpochSec });
    return { token, expiresIn: ttlSeconds };
  }

  async findByToken(token: string): Promise<SessionData | null> {
    const session = this.sessions.get(token);
    if (!session) {
      return null;
    }
    if (this.clock.nowSeconds() >= session.expiresAtEpochSec) {
      this.sessions.delete(token);
      return null;
    }
    return session;
  }
}

function setup() {
  const db = new InMemoryDatabase();
  const users = new InMemoryUserRepository(db);
  const userQueries = new InMemoryUserQueries(db);
  const attemptStore = new InMemoryLoginAttemptStore(db);
  const email = new SpyEmailSender();
  const clock = new FakeClock(new Date('2026-12-09T03:00:00.000Z'));
  const challenges = new InMemoryChallengeStore(clock);
  const sessions = new InMemorySessionStore(clock);

  const register = new RegisterUser(users, email, fixedCode, fakeHasher);
  const verify = new VerifyUser(users);
  const authUserLookup = {
    findByEmail: async (email: string) => {
      const user = await users.findByEmail(email);
      if (!user) return null;
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        passwordHash: user.passwordHash ?? undefined,
        verified: user.verified,
      };
    },
  };
  const login = new LoginUseCase(authUserLookup, fakeHasher, fixedCode, email, challenges, attemptStore, clock, 60);
  const verify2fa = new VerifyTwoFactorUseCase(authUserLookup, challenges, sessions, attemptStore, clock, 1800, 5);
  const getMe = new GetMeQuery(sessions, userQueries);
  const listAttempts = new ListLoginAttemptsQuery(attemptStore);

  return {
    clock,
    email,
    register,
    verify,
    login,
    verify2fa,
    getMe,
    listAttempts,
  };
}

async function registerAndVerify(
  register: RegisterUser,
  verify: VerifyUser,
  name = 'Ana',
  email = 'ana@ifrs.edu.br',
  password = 'SenhaSegura123',
) {
  await register.execute({ name, email, password });
  await verify.execute({ email, code: '123456' });
}

test('login com credenciais corretas envia o código e devolve challengeId', async () => {
  const { register, verify, login, email } = setup();
  await registerAndVerify(register, verify, 'Ana', 'ana@ifrs.edu.br', 'SenhaSegura123');
  email.sent = [];

  const res = await login.execute({ email: 'ana@ifrs.edu.br', password: 'SenhaSegura123' });

  assert.ok(typeof res.challengeId === 'string' && res.challengeId.length > 0);
  assert.equal(res.expiresIn, 60);
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0]?.to, 'ana@ifrs.edu.br');
  assert.match(email.sent[0]?.text ?? '', /123456/);
});

test('credenciais erradas e e-mail inexistente devolvem a mesma resposta', async () => {
  const { register, verify, login } = setup();
  await registerAndVerify(register, verify, 'Ana', 'ana@ifrs.edu.br', 'SenhaSegura123');

  let errUnknownEmail: unknown;
  try {
    await login.execute({ email: 'naoexiste@ifrs.edu.br', password: 'SenhaSegura123' });
  } catch (err) {
    errUnknownEmail = err;
  }

  let errWrongPassword: unknown;
  try {
    await login.execute({ email: 'ana@ifrs.edu.br', password: 'SenhaErrada123' });
  } catch (err) {
    errWrongPassword = err;
  }

  assert.ok(errUnknownEmail instanceof InvalidCredentialsError);
  assert.ok(errWrongPassword instanceof InvalidCredentialsError);
  assert.equal((errUnknownEmail as InvalidCredentialsError).statusCode, 401);
  assert.equal((errWrongPassword as InvalidCredentialsError).statusCode, 401);
  assert.equal(
    (errUnknownEmail as InvalidCredentialsError).message,
    (errWrongPassword as InvalidCredentialsError).message,
  );
});

test('código correto dentro do prazo devolve token, e GET /me funciona com ele', async () => {
  const { register, verify, login, verify2fa, getMe } = setup();
  await registerAndVerify(register, verify, 'Ana', 'ana@ifrs.edu.br', 'SenhaSegura123');

  const { challengeId } = await login.execute({ email: 'ana@ifrs.edu.br', password: 'SenhaSegura123' });
  const auth = await verify2fa.execute({ challengeId, code: '123456' });

  assert.ok(typeof auth.token === 'string' && auth.token.length > 0);
  assert.ok(auth.expiresIn > 0);

  const profile = await getMe.execute(auth.token);
  assert.deepEqual(profile, { name: 'Ana', email: 'ana@ifrs.edu.br' });
  assert.equal('password' in profile, false);
  assert.equal('passwordHash' in profile, false);

  await assert.rejects(() => getMe.execute(undefined), UnauthorizedSessionError);
  await assert.rejects(() => getMe.execute('token-invalido'), UnauthorizedSessionError);
});

test('código usado depois de 60 segundos é rejeitado (com relógio falso)', async () => {
  const { register, verify, login, verify2fa, clock } = setup();
  await registerAndVerify(register, verify, 'Ana', 'ana@ifrs.edu.br', 'SenhaSegura123');

  const { challengeId } = await login.execute({ email: 'ana@ifrs.edu.br', password: 'SenhaSegura123' });
  clock.advanceSeconds(60);

  await assert.rejects(
    () => verify2fa.execute({ challengeId, code: '123456' }),
    InvalidChallengeError,
  );
});

test('o mesmo código não funciona duas vezes', async () => {
  const { register, verify, login, verify2fa } = setup();
  await registerAndVerify(register, verify, 'Ana', 'ana@ifrs.edu.br', 'SenhaSegura123');

  const { challengeId } = await login.execute({ email: 'ana@ifrs.edu.br', password: 'SenhaSegura123' });
  const first = await verify2fa.execute({ challengeId, code: '123456' });
  assert.ok(first.token);

  await assert.rejects(
    () => verify2fa.execute({ challengeId, code: '123456' }),
    InvalidChallengeError,
  );
});

test('a 6ª tentativa errada é bloqueada', async () => {
  const { register, verify, login, verify2fa } = setup();
  await registerAndVerify(register, verify, 'Ana', 'ana@ifrs.edu.br', 'SenhaSegura123');

  const { challengeId } = await login.execute({ email: 'ana@ifrs.edu.br', password: 'SenhaSegura123' });

  for (let i = 1; i <= 5; i += 1) {
    await assert.rejects(
      () => verify2fa.execute({ challengeId, code: '000000' }),
      InvalidChallengeError,
    );
  }

  await assert.rejects(
    () => verify2fa.execute({ challengeId, code: '000000' }),
    TooManyAttemptsError,
  );
});

test('entradas com formato inválido falham na validação Zod antes do caso de uso', () => {
  assert.equal(loginSchema.safeParse({ email: 'nao-e-email', password: '123' }).success, false);
  assert.equal(verifyTwoFactorSchema.safeParse({ challengeId: 'c1', code: '12ab56' }).success, false);
  assert.equal(verifyTwoFactorSchema.safeParse({ challengeId: 'c1', code: '123' }).success, false);
  assert.equal(attemptsQuerySchema.safeParse({ pageSize: '999' }).success, false);
});

test('histórico de tentativas registra eventos sem vazar senha ou código e pagina resultados', async () => {
  const { register, verify, login, verify2fa, listAttempts } = setup();
  await registerAndVerify(register, verify, 'Ana', 'ana@ifrs.edu.br', 'SenhaSegura123');

  await assert.rejects(
    () => login.execute({ email: 'ana@ifrs.edu.br', password: 'Errada' }),
    InvalidCredentialsError,
  );
  const { challengeId } = await login.execute({ email: 'ana@ifrs.edu.br', password: 'SenhaSegura123' });
  await verify2fa.execute({ challengeId, code: '123456' });

  const page = await listAttempts.execute({ email: 'ana@ifrs.edu.br', page: 1, pageSize: 10 });
  assert.equal(page.total, 3);
  assert.deepEqual(
    page.items.map((item) => item.status),
    ['INVALID_CREDENTIALS', 'CODE_SENT', 'SUCCESS'],
  );
  for (const item of page.items) {
    assert.equal('password' in item, false);
    assert.equal('passwordHash' in item, false);
    assert.equal('code' in item, false);
  }
});