import type { User } from '../../domain/User.js';
import type { LoginAttemptRecord } from '../../application/ports/LoginAttemptPorts.js';

/**
 * HEXAGONAL + CQRS: o "banco" em memória, compartilhado pelos adaptadores
 * de escrita (`InMemoryUserRepository`, `InMemoryLoginAttemptStore`) e de
 * leitura (`InMemoryUserQueries`, `InMemoryLoginAttemptStore`).
 */
export class InMemoryDatabase {
  readonly users = new Map<string, User>();
  readonly attempts: LoginAttemptRecord[] = [];
}