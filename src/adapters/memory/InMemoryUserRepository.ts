import type { UserRepository } from '../../application/ports/UserRepository.js';
import type { AuthUserLookup } from '../../application/commands/LoginUseCase.js';
import type { User } from '../../domain/User.js';
import type { InMemoryDatabase } from './InMemoryDatabase.js';

export class InMemoryUserRepository implements UserRepository, AuthUserLookup {
  constructor(private readonly db: InMemoryDatabase) {}

  async findByEmail(email: string): Promise<User | undefined> {
    return this.db.users.get(email.trim().toLowerCase());
  }

  async save(user: User): Promise<void> {
    this.db.users.set(user.email.toLowerCase(), user);
  }
}