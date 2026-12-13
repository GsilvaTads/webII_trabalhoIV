export type TwoFactorChallenge = {
  challengeId: string;
  userId: string;
  email: string;
  code: string;
  expiresAtEpochSec: number;
};

export type ConsumeChallengeResult =
  | { status: 'FOUND'; challenge: TwoFactorChallenge }
  | { status: 'NOT_FOUND_OR_EXPIRED' };

export interface TwoFactorChallengeStore {
  save(challenge: TwoFactorChallenge, ttlSeconds: number): Promise<void>;
  consumeAtomic(challengeId: string): Promise<ConsumeChallengeResult>;
  incrementFailedAttempts(challengeId: string, ttlSeconds: number): Promise<number>;
  invalidate(challengeId: string): Promise<void>;
}