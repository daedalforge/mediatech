import type { Library, User } from "../../domain/types.js";
import type { SqliteDatabase } from "../db/database.js";

export interface UserRecord extends User {
  readonly passwordHash: string;
}

export interface SessionRecord {
  readonly tokenHash: string;
  readonly userId: string;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface CreateAccountInput {
  readonly user: UserRecord;
  readonly library: Library;
}

export interface AuthRepository {
  findUserByEmail(email: string): UserRecord | null;
  findUserById(id: string): UserRecord | null;
  countUsers(): number;
  /** Crée le compte, sa bibliothèque par défaut et son appartenance ; reprend les livres orphelins pour le premier compte. */
  createAccount(input: CreateAccountInput): number;
  insertSession(session: SessionRecord): void;
  findUserBySessionTokenHash(tokenHash: string, nowISO: string): User | null;
  deleteSessionByTokenHash(tokenHash: string): void;
  deleteExpiredSessions(nowISO: string): number;
}

export class EmailTakenError extends Error {
  constructor() {
    super("Un compte existe déjà avec cette adresse e-mail.");
    this.name = "EmailTakenError";
  }
}

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  created_at: string;
}

interface PublicUserRow {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
}

function rowToUser(row: PublicUserRow): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at,
  };
}

function rowToUserRecord(row: UserRow): UserRecord {
  return { ...rowToUser(row), passwordHash: row.password_hash };
}

function isUniqueConstraint(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && code.startsWith("SQLITE_CONSTRAINT");
}

export class SqliteAuthRepository implements AuthRepository {
  private readonly db: SqliteDatabase;

  constructor(db: SqliteDatabase) {
    this.db = db;
  }

  findUserByEmail(email: string): UserRecord | null {
    const row = this.db
      .prepare(
        "SELECT id, email, display_name, password_hash, created_at FROM users WHERE email = ?",
      )
      .get(email) as UserRow | undefined;
    return row ? rowToUserRecord(row) : null;
  }

  findUserById(id: string): UserRecord | null {
    const row = this.db
      .prepare(
        "SELECT id, email, display_name, password_hash, created_at FROM users WHERE id = ?",
      )
      .get(id) as UserRow | undefined;
    return row ? rowToUserRecord(row) : null;
  }

  countUsers(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
    return row.count;
  }

  createAccount(input: CreateAccountInput): number {
    const insertUser = this.db.prepare(
      "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
    );
    const insertLibrary = this.db.prepare(
      "INSERT INTO libraries (id, owner_id, name, created_at) VALUES (?, ?, ?, ?)",
    );
    const insertOwnerMembership = this.db.prepare(
      "INSERT INTO library_members (library_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)",
    );
    const setDefaultLibrary = this.db.prepare(
      "UPDATE users SET default_library_id = ? WHERE id = ?",
    );
    const claimOrphanBooks = this.db.prepare(
      "UPDATE books SET library_id = ? WHERE library_id IS NULL",
    );
    const insertOwnerReads = this.db.prepare(
      `INSERT OR IGNORE INTO book_reads (book_id, user_id, status, started_on, finished_on, rating, review)
       SELECT id, ?, status, started_on, finished_on, rating, review
       FROM books WHERE library_id = ?`,
    );
    const run = this.db.transaction((account: CreateAccountInput): number => {
      const userCount = this.countUsers();
      insertUser.run(
        account.user.id,
        account.user.email,
        account.user.displayName,
        account.user.passwordHash,
        account.user.createdAt,
      );
      insertLibrary.run(
        account.library.id,
        account.library.ownerId,
        account.library.name,
        account.library.createdAt,
      );
      insertOwnerMembership.run(
        account.library.id,
        account.user.id,
        account.library.createdAt,
      );
      setDefaultLibrary.run(account.library.id, account.user.id);
      if (userCount > 0) return 0;
      const claimed = claimOrphanBooks.run(account.library.id).changes;
      insertOwnerReads.run(account.user.id, account.library.id);
      return claimed;
    });
    try {
      return run(input);
    } catch (error) {
      if (isUniqueConstraint(error)) throw new EmailTakenError();
      throw error;
    }
  }

  insertSession(session: SessionRecord): void {
    this.db
      .prepare(
        "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
      )
      .run(session.tokenHash, session.userId, session.createdAt, session.expiresAt);
  }

  findUserBySessionTokenHash(tokenHash: string, nowISO: string): User | null {
    const row = this.db
      .prepare(
        `SELECT u.id, u.email, u.display_name, u.created_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?`,
      )
      .get(tokenHash, nowISO) as PublicUserRow | undefined;
    return row ? rowToUser(row) : null;
  }

  deleteSessionByTokenHash(tokenHash: string): void {
    this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
  }

  deleteExpiredSessions(nowISO: string): number {
    return this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowISO).changes;
  }
}
