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
