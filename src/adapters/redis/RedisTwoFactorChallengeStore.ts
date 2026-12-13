import type { createClient } from 'redis';
import type { Clock } from '../../application/ports/Clock.js';
import type {
  ConsumeChallengeResult,
  TwoFactorChallenge,
  TwoFactorChallengeStore,
} from '../../application/ports/TwoFactorChallengeStore.js';

export type RedisClientType = ReturnType<typeof createClient>;

export class RedisTwoFactorChallengeStore implements TwoFactorChallengeStore {
  constructor(
    private readonly redis: RedisClientType,
    private readonly clock: Clock,
  ) {}

  private key(challengeId: string): string {
    return `2fa:${challengeId}`;
  }

  private attemptsKey(challengeId: string): string {
    return `2fa:attempts:${challengeId}`;
  }

  async save(challenge: TwoFactorChallenge, ttlSeconds: number): Promise<void> {
    await this.redis.set(this.key(challenge.challengeId), JSON.stringify(challenge), { EX: ttlSeconds });
  }

  async consumeAtomic(challengeId: string): Promise<ConsumeChallengeResult> {
    const raw = await this.redis.getDel(this.key(challengeId));
    if (!raw) {
      return { status: 'NOT_FOUND_OR_EXPIRED' };
    }
    const parsed = JSON.parse(raw) as TwoFactorChallenge;
    if (this.clock.nowSeconds() >= parsed.expiresAtEpochSec) {
      return { status: 'NOT_FOUND_OR_EXPIRED' };
    }
    return { status: 'FOUND', challenge: parsed };
  }

  async incrementFailedAttempts(challengeId: string, ttlSeconds: number): Promise<number> {
    const k = this.attemptsKey(challengeId);
    const count = await this.redis.incr(k);
    await this.redis.expire(k, ttlSeconds);
    return count;
  }

  async invalidate(challengeId: string): Promise<void> {
    await this.redis.del([this.key(challengeId), this.attemptsKey(challengeId)]);
  }
}