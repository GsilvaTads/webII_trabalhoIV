import type {
  LoginAttemptQueries,
  LoginAttemptRecord,
  LoginAttemptStatus,
  PageResult,
} from '../ports/LoginAttemptPorts.js';

export class ListLoginAttemptsQuery {
  constructor(private readonly attemptQueries: LoginAttemptQueries) {}

  async execute(params: {
    email?: string;
    status?: LoginAttemptStatus;
    page: number;
    pageSize: number;
  }): Promise<PageResult<LoginAttemptRecord>> {
    return this.attemptQueries.list(params);
  }
}