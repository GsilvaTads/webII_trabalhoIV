export type SessionData = {
  token: string;
  userId: string;
  email: string;
  expiresAtEpochSec: number;
};

export interface SessionStore {
  create(userId: string, email: string, ttlSeconds: number): Promise<{ token: string; expiresIn: number }>;
  findByToken(token: string): Promise<SessionData | null>;
}