import type { CodeGenerator } from '../ports/CodeGenerator.js';
import type { EmailSender } from '../ports/EmailSender.js';
import type { PasswordHasher } from '../ports/PasswordHasher.js';
import type { UserRepository } from '../ports/UserRepository.js';
import { User } from '../../domain/User.js';
import { EmailAlreadyExistsError } from '../../domain/errors.js';

export type RegisterUserInput = {
  name: string;
  email: string;
  password: string;
};

export type RegisterUserOutput = {
  name: string;
  email: string;
  verified: boolean;
};

export class RegisterUser {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly emailSender: EmailSender,
    private readonly codeGenerator: CodeGenerator,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(input: RegisterUserInput): Promise<RegisterUserOutput> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw new EmailAlreadyExistsError();
    }

    const verificationCode = this.codeGenerator.generate();
    const passwordHash = await this.passwordHasher.hash(input.password);
    const user = User.create(input.name, normalizedEmail, verificationCode, passwordHash);

    await this.userRepository.save(user);
    await this.emailSender.sendVerificationCode(
      { name: user.name, email: user.email },
      verificationCode,
    );

    return {
      name: user.name,
      email: user.email,
      verified: user.verified,
    };
  }
}