import type { SessionStore } from '../ports/SessionStore.js';
import { UnauthorizedSessionError } from '../../domain/errors.js';

export type MeDTO = {
  name: string;
  email: string;
};

export interface UserProfileReader {
  findProfileByEmail(email: string): Promise<MeDTO | null>;
}

export class GetMeQuery {
  constructor(
    private readonly sessionStore: SessionStore,
    private readonly userProfileReader: UserProfileReader,
  ) {}

  async execute(token: string | undefined): Promise<MeDTO> {
    if (!token) {
      throw new UnauthorizedSessionError();
    }
    const session = await this.sessionStore.findByToken(token);
    if (!session) {
      throw new UnauthorizedSessionError();
    }
    const profile = await this.userProfileReader.findProfileByEmail(session.email);
    if (!profile) {
      throw new UnauthorizedSessionError();
    }
    return { name: profile.name, email: profile.email };
  }
}