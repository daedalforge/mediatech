import type { SqliteDatabase } from "./database.js";

export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
}

/** Migrations additives, appliquées dans l'ordre et jamais modifiées après coup. */
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "create_books",
    sql: `
      CREATE TABLE books (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        author TEXT NOT NULL DEFAULT '',
        isbn TEXT,
        type TEXT NOT NULL CHECK (type IN ('novel', 'comic', 'manga', 'essay', 'other')),
        status TEXT NOT NULL CHECK (status IN ('to-read', 'reading', 'read')),
        rating INTEGER CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
        review TEXT,
        description TEXT,
        tags TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags)),
        cover TEXT,
        added_on TEXT NOT NULL,
        started_on TEXT,
        finished_on TEXT
      );
    `,
  },
  {
    version: 2,
    name: "create_accounts_and_libraries",
    sql: `
      CREATE TABLE users (
        id TEXT PRIMARY KEY NOT NULL,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
      CREATE INDEX sessions_user_id_idx ON sessions(user_id);
      CREATE TABLE libraries (
        id TEXT PRIMARY KEY NOT NULL,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX libraries_owner_name_idx ON libraries(owner_id, name COLLATE NOCASE);
      CREATE INDEX libraries_owner_id_idx ON libraries(owner_id);
      ALTER TABLE books ADD COLUMN library_id TEXT REFERENCES libraries(id) ON DELETE CASCADE;
      CREATE INDEX books_library_id_idx ON books(library_id);
    `,
  },
];

/** Applique les migrations non encore appliquées, dans une transaction. */
export function migrate(db: SqliteDatabase): void {
  db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
  );
  const appliedRows = db.prepare("SELECT version FROM schema_migrations").all() as ReadonlyArray<{
    version: number;
  }>;
  const applied = new Set(appliedRows.map((row) => row.version));
  const insertMigration = db.prepare(
    "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
  );
  const applyAll = db.transaction(() => {
    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue;
      db.exec(migration.sql);
      insertMigration.run(migration.version, migration.name, new Date().toISOString());
    }
  });
  applyAll();
}
