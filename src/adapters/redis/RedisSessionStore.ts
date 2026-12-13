import crypto from 'node:crypto';
import type { Clock } from '../../application/ports/Clock.js';
import type { SessionData, SessionStore } from '../../application/ports/SessionStore.js';
import type { RedisClientType } from './RedisTwoFactorChallengeStore.js';

export class RedisSessionStore implements SessionStore {
  constructor(
    private readonly redis: RedisClientType,
    private readonly clock: Clock,
  ) {}

  private key(token: string): string {
    return `session:${token}`;
  }

  async create(
    userId: string,
    email: string,
    ttlSeconds: number,
  ): Promise<{ token: string; expiresIn: number }> {
    const token = crypto.randomBytes(24).toString('hex');
    const expiresAtEpochSec = this.clock.nowSeconds() + ttlSeconds;
    const payload: SessionData = { token, userId, email, expiresAtEpochSec };

    await this.redis.set(this.key(token), JSON.stringify(payload), { EX: ttlSeconds });
    return { token, expiresIn: ttlSeconds };
  }

  async findByToken(token: string): Promise<SessionData | null> {
    const raw = await this.redis.get(this.key(token));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as SessionData;
    if (this.clock.nowSeconds() >= parsed.expiresAtEpochSec) {
      await this.redis.del(this.key(token));
      return null;
    }
    return parsed;
  }
}