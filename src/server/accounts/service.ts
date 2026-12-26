import {
  DEFAULT_LIBRARY_NAME,
  createLibrary,
  createUser,
  normalizeEmail,
} from "../../domain/accounts.js";
import type { User } from "../../domain/types.js";
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  verifyPassword,
} from "./passwords.js";
import {
  EmailTakenError,
  type AuthRepository,
} from "./repository.js";
import {
  SESSION_TTL_SECONDS,
  generateSessionToken,
  hashSessionToken,
} from "./sessions.js";

export type AccountErrorCode = "email_taken" | "invalid_credentials";

export class AccountError extends Error {
  readonly code: AccountErrorCode;

  constructor(code: AccountErrorCode, message: string) {
    super(message);
    this.name = "AccountError";
    this.code = code;
  }
}

export interface RegisterInput {
  readonly displayName: string;
  readonly email: string;
  readonly password: string;
}

export interface LoginInput {
  readonly email: string;
  readonly password: string;
}

export interface AuthResult {
  readonly user: User;
  readonly token: string;
}

export interface AccountsServiceOptions {
  readonly now: () => Date;
  readonly newId: () => string;
}

/** Orchestre les comptes locaux, les mots de passe et les sessions. */
export class AccountsService {
  private readonly repository: AuthRepository;
  private readonly now: () => Date;
  private readonly newId: () => string;

  constructor(repository: AuthRepository, options: AccountsServiceOptions) {
    this.repository = repository;
    this.now = options.now;
    this.newId = options.newId;
  }

  async register(input: RegisterInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    if (this.repository.findUserByEmail(email)) throw emailTakenError();
    const passwordHash = await hashPassword(input.password);
    const now = this.now();
    const nowISO = now.toISOString();
    const user = createUser(
      { id: this.newId(), email, displayName: input.displayName },
      nowISO,
    );
    const library = createLibrary(
      { id: this.newId(), ownerId: user.id, name: DEFAULT_LIBRARY_NAME },
      nowISO,
    );
    try {
      this.repository.createAccount({ user: { ...user, passwordHash }, library });
    } catch (error) {
      if (error instanceof EmailTakenError) throw emailTakenError();
      throw error;
    }
    return this.startSession(user);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const record = this.repository.findUserByEmail(normalizeEmail(input.email));
    const valid = await verifyPassword(input.password, record?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!record || !valid) {
      throw new AccountError("invalid_credentials", "Email ou mot de passe incorrect.");
    }
    return this.startSession(record);
  }

  authenticate(token: string): User | null {
    return this.repository.findUserBySessionTokenHash(
      hashSessionToken(token),
      this.now().toISOString(),
    );
  }

  /** Recherche un compte pour une invitation, sans exposer son empreinte de mot de passe. */
  findUserByEmail(email: string): User | null {
    const record = this.repository.findUserByEmail(normalizeEmail(email));
    if (!record) return null;
    return {
      id: record.id,
      email: record.email,
      displayName: record.displayName,
      createdAt: record.createdAt,
    };
  }

  logout(token: string): void {
    this.repository.deleteSessionByTokenHash(hashSessionToken(token));
  }

  private startSession(user: User): AuthResult {
    const now = this.now();
    this.repository.deleteExpiredSessions(now.toISOString());
    const token = generateSessionToken();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
    this.repository.insertSession({
      tokenHash: hashSessionToken(token),
      userId: user.id,
      createdAt: now.toISOString(),
      expiresAt,
    });
    return { user, token };
  }
}

function emailTakenError(): AccountError {
  return new AccountError(
    "email_taken",
    "Un compte existe déjà avec cette adresse e-mail.",
  );
}
