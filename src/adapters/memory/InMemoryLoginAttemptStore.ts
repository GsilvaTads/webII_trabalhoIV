import crypto from 'node:crypto';
import type {
  LoginAttemptQueries,
  LoginAttemptRecord,
  LoginAttemptStatus,
  LoginAttemptWriter,
  PageResult,
} from '../../application/ports/LoginAttemptPorts.js';
import type { InMemoryDatabase } from './InMemoryDatabase.js';

export class InMemoryLoginAttemptStore implements LoginAttemptWriter, LoginAttemptQueries {
  constructor(private readonly db: InMemoryDatabase) {}

  async record(entry: { email: string; status: LoginAttemptStatus; occurredAt: Date }): Promise<void> {
    this.db.attempts.push({
      id: crypto.randomUUID(),
      email: entry.email,
      status: entry.status,
      occurredAt: entry.occurredAt.toISOString(),
    });
  }

  async list(params: {
    email?: string;
    status?: LoginAttemptStatus;
    page: number;
    pageSize: number;
  }): Promise<PageResult<LoginAttemptRecord>> {
    let filtered = [...this.db.attempts];

    if (params.email) {
      const target = params.email.trim().toLowerCase();
      filtered = filtered.filter((a) => a.email.toLowerCase().includes(target));
    }
    if (params.status) {
      filtered = filtered.filter((a) => a.status === params.status);
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
    const safePage = Math.min(Math.max(1, params.page), totalPages);
    const start = (safePage - 1) * params.pageSize;
    const items = filtered.slice(start, start + params.pageSize);

    return { items, page: safePage, pageSize: params.pageSize, total, totalPages };
  }
}