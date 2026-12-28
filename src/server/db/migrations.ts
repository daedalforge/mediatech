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
  {
    version: 3,
    name: "share_libraries_and_per_user_reads",
    sql: `
      CREATE TABLE library_members (
        library_id TEXT NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
        joined_at TEXT NOT NULL,
        PRIMARY KEY (library_id, user_id)
      );
      CREATE INDEX library_members_user_id_idx ON library_members(user_id);
      CREATE UNIQUE INDEX library_members_owner_idx ON library_members(library_id) WHERE role = 'owner';

      INSERT INTO library_members (library_id, user_id, role, joined_at)
        SELECT id, owner_id, 'owner', created_at FROM libraries;

      CREATE TABLE library_invitations (
        id TEXT PRIMARY KEY NOT NULL,
        library_id TEXT NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX library_invitations_library_email_idx
        ON library_invitations(library_id, email);
      CREATE INDEX library_invitations_email_idx ON library_invitations(email);

      CREATE TABLE book_reads (
        book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK (status IN ('to-read', 'reading', 'read')),
        started_on TEXT,
        finished_on TEXT,
        rating INTEGER CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
        review TEXT,
        PRIMARY KEY (book_id, user_id)
      );
      CREATE INDEX book_reads_user_id_idx ON book_reads(user_id);

      INSERT INTO book_reads (book_id, user_id, status, started_on, finished_on, rating, review)
        SELECT b.id, l.owner_id, b.status, b.started_on, b.finished_on, b.rating, b.review
        FROM books b JOIN libraries l ON l.id = b.library_id;
    `,
  },
  {
    version: 4,
    name: "book_locations",
    sql: `
      CREATE TABLE locations (
        id TEXT PRIMARY KEY NOT NULL,
        library_id TEXT NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
        parent_id TEXT REFERENCES locations(id) ON DELETE CASCADE,
        level TEXT NOT NULL CHECK (level IN ('building', 'room', 'shelf')),
        name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX locations_library_id_idx ON locations(library_id);
      CREATE INDEX locations_parent_id_idx ON locations(parent_id);
      CREATE UNIQUE INDEX locations_root_name_idx
        ON locations(library_id, name COLLATE NOCASE)
        WHERE parent_id IS NULL;
      CREATE UNIQUE INDEX locations_child_name_idx
        ON locations(library_id, parent_id, name COLLATE NOCASE)
        WHERE parent_id IS NOT NULL;

      ALTER TABLE books ADD COLUMN location_id TEXT REFERENCES locations(id) ON DELETE SET NULL;
      CREATE INDEX books_location_id_idx ON books(location_id);
    `,
  },
  {
    version: 5,
    name: "cover_cache",
    sql: `
      CREATE TABLE cover_cache (
        isbn TEXT PRIMARY KEY NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('found', 'missing')),
        content_type TEXT,
        data BLOB,
        source TEXT,
        fetched_at TEXT NOT NULL
      );
      CREATE INDEX cover_cache_fetched_at_idx ON cover_cache(fetched_at);
    `,
  },
  {
    version: 6,
    name: "cover_uploads",
    sql: `
      CREATE TABLE cover_uploads (
        id TEXT PRIMARY KEY NOT NULL,
        library_id TEXT NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
        content_type TEXT NOT NULL,
        data BLOB NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX cover_uploads_library_id_idx ON cover_uploads(library_id);
    `,
  },
  {
    version: 7,
    name: "book_types_to_tags",
    sql: `
      UPDATE books
      SET tags = json_insert(
        tags,
        '$[#]',
        CASE type
          WHEN 'novel' THEN 'roman'
          WHEN 'comic' THEN 'bd'
          WHEN 'manga' THEN 'manga'
          WHEN 'essay' THEN 'essai'
          ELSE 'autre'
        END
      )
      WHERE NOT EXISTS (
        SELECT 1
        FROM json_each(books.tags) AS existing_tags
        WHERE lower(trim(existing_tags.value)) = CASE books.type
          WHEN 'novel' THEN 'roman'
          WHEN 'comic' THEN 'bd'
          WHEN 'manga' THEN 'manga'
          WHEN 'essay' THEN 'essai'
          ELSE 'autre'
        END
      );
    `,
  },
  {
    version: 8,
    name: "default_library_preference",
    sql: `
      ALTER TABLE users ADD COLUMN default_library_id TEXT REFERENCES libraries(id) ON DELETE SET NULL;

      UPDATE users
      SET default_library_id = (
        SELECT l.id
        FROM libraries l
        JOIN library_members lm ON lm.library_id = l.id AND lm.user_id = users.id
        ORDER BY CASE lm.role WHEN 'owner' THEN 0 ELSE 1 END, l.created_at ASC, l.rowid ASC
        LIMIT 1
      );
    `,
  },
  {
    version: 9,
    name: "book_enrichment",
    sql: `
      ALTER TABLE books ADD COLUMN enrichment_checked_at TEXT;
    `,
  },
  {
    version: 10,
    name: "book_loans",
    sql: `
      CREATE TABLE book_loans (
        id TEXT PRIMARY KEY NOT NULL,
        book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
        direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
        counterparty TEXT NOT NULL,
        loaned_on TEXT NOT NULL,
        due_on TEXT,
        returned_on TEXT
      );
      CREATE INDEX book_loans_book_id_idx ON book_loans(book_id);
      CREATE UNIQUE INDEX book_loans_active_idx ON book_loans(book_id) WHERE returned_on IS NULL;
    `,
  },
  {
    version: 11,
    name: "user_theme_preferences",
    sql: `
      CREATE TABLE user_theme_preferences (
        user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        active_theme_id TEXT NOT NULL DEFAULT 'carnet',
        custom_themes TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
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
