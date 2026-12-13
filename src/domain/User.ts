import crypto from 'node:crypto';
import {
  InvalidUserDataError,
  InvalidVerificationCodeError,
  UserAlreadyVerifiedError,
} from './errors.js';

export class User {
  readonly id: string;
  private _passwordHash: string | null;

  private constructor(
    id: string,
    readonly name: string,
    readonly email: string,
    private verificationCode: string | null,
    private _verified: boolean,
    passwordHash: string | null,
  ) {
    this.id = id;
    this._passwordHash = passwordHash;
  }

  static create(
    name: string,
    email: string,
    verificationCode: string,
    passwordHash: string | null = null,
    id: string = crypto.randomUUID(),
  ): User {
    if (name.trim().length < 2) {
      throw new InvalidUserDataError('O nome deve ter pelo menos 2 caracteres');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new InvalidUserDataError('E-mail inválido');
    }
    return new User(id, name.trim(), email.toLowerCase(), verificationCode, false, passwordHash);
  }

  get verified(): boolean {
    return this._verified;
  }

  get passwordHash(): string | null {
    return this._passwordHash;
  }

  setPasswordHash(hash: string): void {
    this._passwordHash = hash;
  }

  verify(code: string): void {
    if (this._verified) {
      throw new UserAlreadyVerifiedError();
    }
    if (code !== this.verificationCode) {
      throw new InvalidVerificationCodeError();
    }
    this._verified = true;
    this.verificationCode = null;
  }
}