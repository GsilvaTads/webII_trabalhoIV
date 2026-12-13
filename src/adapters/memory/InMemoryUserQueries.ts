import type { UserQueries, UserSummaryDTO } from '../../application/ports/UserQueries.js';
import type { UserProfileReader, MeDTO } from '../../application/queries/GetMeQuery.js';
import type { PageResult } from '../../application/ports/LoginAttemptPorts.js';
import type { InMemoryDatabase } from './InMemoryDatabase.js';

export type ListUsersParams = {
  verified?: boolean;
  page?: number;
  pageSize?: number;
};

export class InMemoryUserQueries implements UserQueries, UserProfileReader {
  constructor(private readonly db: InMemoryDatabase) {}

  async listAll(): Promise<UserSummaryDTO[]> {
    return Array.from(this.db.users.values())
      .map((u) => ({
        name: u.name,
        email: u.email,
        verified: u.verified,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async list(params: ListUsersParams = {}): Promise<PageResult<UserSummaryDTO>> {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 10;

    let items = Array.from(this.db.users.values())
      .map((u) => ({
        name: u.name,
        email: u.email,
        verified: u.verified,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (typeof params.verified === 'boolean') {
      items = items.filter((u) => u.verified === params.verified);
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;
    const paginated = items.slice(start, start + pageSize);

    return {
      items: paginated,
      page: safePage,
      pageSize,
      total,
      totalPages,
    };
  }

  async findProfileByEmail(email: string): Promise<MeDTO | null> {
    const user = this.db.users.get(email.trim().toLowerCase());
    if (!user) {
      return null;
    }
    return {
      name: user.name,
      email: user.email,
    };
  }
}