import type { Clock } from '../ports/Clock.js';
import type { LoginAttemptWriter } from '../ports/LoginAttemptPorts.js';
import type { SessionStore } from '../ports/SessionStore.js';
import type { TwoFactorChallengeStore } from '../ports/TwoFactorChallengeStore.js';
import { InvalidChallengeError, TooManyAttemptsError } from '../../domain/errors.js';

export class VerifyTwoFactorUseCase {
  constructor(
    private readonly userLookup: { findByEmail(email: string): Promise<{ id: string; email: string } | null> },
    private readonly challengeStore: TwoFactorChallengeStore,
    private readonly sessionStore: SessionStore,
    private readonly attemptWriter: LoginAttemptWriter,
    private readonly clock: Clock,
    private readonly sessionTtlSeconds = 1800,
    private readonly maxAttempts = 5,
  ) {}

  async execute(input: { challengeId: string; code: string }): Promise<{ token: string; expiresIn: number }> {
    const now = this.clock.now();
    const nowSec = this.clock.nowSeconds();
    const consumed = await this.challengeStore.consumeAtomic(input.challengeId);

    if (consumed.status === 'NOT_FOUND_OR_EXPIRED') {
      await this.attemptWriter.record({
        email: `challenge:${input.challengeId}`,
        status: 'EXPIRED',
        occurredAt: now,
      });
      throw new InvalidChallengeError();
    }

    const { challenge } = consumed;

    if (nowSec >= challenge.expiresAtEpochSec) {
      await this.challengeStore.invalidate(challenge.challengeId);
      await this.attemptWriter.record({
        email: challenge.email,
        status: 'EXPIRED',
        occurredAt: now,
      });
      throw new InvalidChallengeError();
    }

    if (challenge.code !== input.code) {
      const remainingTtl = Math.max(1, challenge.expiresAtEpochSec - nowSec);
      const attempts = await this.challengeStore.incrementFailedAttempts(challenge.challengeId, remainingTtl);

      if (attempts > this.maxAttempts) {
        await this.challengeStore.invalidate(challenge.challengeId);
        await this.attemptWriter.record({
          email: challenge.email,
          status: 'BLOCKED',
          occurredAt: now,
        });
        throw new TooManyAttemptsError();
      }

      await this.challengeStore.save(challenge, remainingTtl);
      await this.attemptWriter.record({
        email: challenge.email,
        status: 'INVALID_CODE',
        occurredAt: now,
      });
      throw new InvalidChallengeError();
    }

    const user = await this.userLookup.findByEmail(challenge.email);
    const session = await this.sessionStore.create(
      user?.id ?? challenge.userId,
      challenge.email,
      this.sessionTtlSeconds,
    );

    await this.attemptWriter.record({
      email: challenge.email,
      status: 'SUCCESS',
      occurredAt: now,
    });

    return session;
  }
}