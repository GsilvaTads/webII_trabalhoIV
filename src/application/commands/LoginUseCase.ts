import crypto from 'node:crypto';
import type { Clock } from '../ports/Clock.js';
import type { CodeGenerator } from '../ports/CodeGenerator.js';
import type { EmailSender } from '../ports/EmailSender.js';
import type { LoginAttemptWriter } from '../ports/LoginAttemptPorts.js';
import type { PasswordHasher } from '../ports/PasswordHasher.js';
import type { TwoFactorChallengeStore } from '../ports/TwoFactorChallengeStore.js';
import { InvalidCredentialsError } from '../../domain/errors.js';

export type UserRecordForAuth = {
  id: string;
  name: string;
  email: string;
  passwordHash?: string;
  verified?: boolean;
  isVerified?: boolean;
};

export interface AuthUserLookup {
  findByEmail(email: string): Promise<UserRecordForAuth | null>;
}

export type LoginNotifiableSender = EmailSender & {
  sendLoginCode?: (user: { name: string; email: string }, code: string) => Promise<void>;
};

export class LoginUseCase {
  constructor(
    private readonly userLookup: AuthUserLookup,
    private readonly passwordHasher: PasswordHasher,
    private readonly codeGenerator: CodeGenerator,
    private readonly emailSender: LoginNotifiableSender,
    private readonly challengeStore: TwoFactorChallengeStore,
    private readonly attemptWriter: LoginAttemptWriter,
    private readonly clock: Clock,
    private readonly ttlSeconds = 60,
  ) {}

  async execute(input: { email: string; password: string }): Promise<{ challengeId: string; expiresIn: number }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const now = this.clock.now();
    const user = await this.userLookup.findByEmail(normalizedEmail);

    const isVerified = Boolean(user?.verified ?? user?.isVerified);
    const passwordOk = user?.passwordHash ? await this.passwordHasher.compare(input.password, user.passwordHash) : false;

    if (!user || !isVerified || !passwordOk) {
      await this.attemptWriter.record({
        email: normalizedEmail,
        status: 'INVALID_CREDENTIALS',
        occurredAt: now,
      });
      throw new InvalidCredentialsError();
    }

    const code = this.codeGenerator.generate();
    const challengeId = crypto.randomUUID();
    const expiresAtEpochSec = this.clock.nowSeconds() + this.ttlSeconds;

    await this.challengeStore.save(
      { challengeId, userId: user.id, email: user.email, code, expiresAtEpochSec },
      this.ttlSeconds,
    );

    if (typeof this.emailSender.sendLoginCode === 'function') {
      await this.emailSender.sendLoginCode({ name: user.name, email: user.email }, code);
    } else {
      await this.emailSender.send({
        to: user.email,
        subject: 'Código de verificação 2FA',
        text: `Código de acesso: ${code} (expira em ${this.ttlSeconds}s).`,
      });
    }

    await this.attemptWriter.record({
      email: user.email,
      status: 'CODE_SENT',
      occurredAt: now,
    });

    return { challengeId, expiresIn: this.ttlSeconds };
  }
}