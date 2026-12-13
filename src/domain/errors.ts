export class DomainError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class InvalidUserDataError extends DomainError {
  constructor(message = 'Dados de usuário inválidos.') {
    super(400, message, 'INVALID_USER_DATA');
  }
}

export class EmailAlreadyExistsError extends DomainError {
  constructor(message = 'E-mail já cadastrado.') {
    super(409, message, 'EMAIL_ALREADY_EXISTS');
  }
}

export { EmailAlreadyExistsError as EmailAlreadyRegisteredError };

export class UserNotFoundError extends DomainError {
  constructor(message = 'Usuário não encontrado.') {
    super(404, message, 'USER_NOT_FOUND');
  }
}

export class UserAlreadyVerifiedError extends DomainError {
  constructor(message = 'Usuário já verificado.') {
    super(409, message, 'USER_ALREADY_VERIFIED');
  }
}

export class InvalidVerificationCodeError extends DomainError {
  constructor(message = 'Código de verificação inválido.') {
    super(400, message, 'INVALID_VERIFICATION_CODE');
  }
}

export class InvalidCredentialsError extends DomainError {
  constructor() {
    super(401, 'Credenciais inválidas.', 'INVALID_CREDENTIALS');
  }
}

export class InvalidChallengeError extends DomainError {
  constructor() {
    super(401, 'Código de verificação inválido, expirado ou já utilizado.', 'INVALID_CHALLENGE');
  }
}

export class TooManyAttemptsError extends DomainError {
  constructor() {
    super(429, 'Número máximo de tentativas excedido.', 'TOO_MANY_ATTEMPTS');
  }
}

export class UnauthorizedSessionError extends DomainError {
  constructor() {
    super(401, 'Sessão inválida ou expirada.', 'UNAUTHORIZED');
  }
}