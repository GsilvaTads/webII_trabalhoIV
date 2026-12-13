export type LoginAttemptStatus =
  | 'INVALID_CREDENTIALS'
  | 'CODE_SENT'
  | 'INVALID_CODE'
  | 'EXPIRED'
  | 'BLOCKED'
  | 'SUCCESS';

export type LoginAttemptRecord = {
  id: string;
  email: string;
  status: LoginAttemptStatus;
  occurredAt: string;
};

export type PageResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export interface LoginAttemptWriter {
  record(entry: { email: string; status: LoginAttemptStatus; occurredAt: Date }): Promise<void>;
}

export interface LoginAttemptQueries {
  list(params: {
    email?: string;
    status?: LoginAttemptStatus;
    page: number;
    pageSize: number;
  }): Promise<PageResult<LoginAttemptRecord>>;
}