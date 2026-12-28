import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type SqliteDatabase } from "./database.js";
import { migrate, MIGRATIONS } from "./migrations.js";

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function freshDb(): SqliteDatabase {
  db = openDatabase(":memory:");
  return db;
}

describe("migrate", () => {
  it("crée le schéma initial", () => {
    const database = freshDb();
    migrate(database);
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as Array<{ name: string }>;
    expect(tables.map((row) => row.name)).toContain("books");
    expect(tables.map((row) => row.name)).toContain("users");
    expect(tables.map((row) => row.name)).toContain("sessions");
    expect(tables.map((row) => row.name)).toContain("libraries");
    expect(tables.map((row) => row.name)).toContain("library_members");
    expect(tables.map((row) => row.name)).toContain("library_invitations");
    expect(tables.map((row) => row.name)).toContain("book_reads");
    expect(tables.map((row) => row.name)).toContain("book_loans");
    expect(tables.map((row) => row.name)).toContain("locations");
    expect(tables.map((row) => row.name)).toContain("cover_cache");
    expect(tables.map((row) => row.name)).toContain("cover_uploads");
    expect(tables.map((row) => row.name)).toContain("user_theme_preferences");
    expect(tables.map((row) => row.name)).toContain("schema_migrations");
    const versions = database.prepare("SELECT version FROM schema_migrations").all() as Array<{ version: number }>;
    expect(versions).toEqual(MIGRATIONS.map((migration) => ({ version: migration.version })));
  });

  it("est idempotente", () => {
    const database = freshDb();
    migrate(database);
    migrate(database);
    const count = database.prepare("SELECT COUNT(*) AS count FROM schema_migrations").get() as { count: number };
    expect(count.count).toBe(MIGRATIONS.length);
  });

  it("refuse les types, statuts et notes invalides au niveau du schéma", () => {
    const database = freshDb();
    migrate(database);
    const insert = database.prepare(
      "INSERT INTO books (id, title, author, type, status, rating, tags, added_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    expect(() => insert.run("b1", "Titre", "", "film", "to-read", null, "[]", "2026-12-25")).toThrow();
    expect(() => insert.run("b2", "Titre", "", "novel", "finished", null, "[]", "2026-12-25")).toThrow();
    expect(() => insert.run("b3", "Titre", "", "novel", "to-read", 6, "[]", "2026-12-25")).toThrow();
  });

  it("migre une base v1 sans perdre les livres existants", () => {
    const database = freshDb();
    const initial = MIGRATIONS.find((migration) => migration.version === 1);
    if (!initial) throw new Error("Migrations v1 attendue.");
    database.exec(
      "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
    );
    database.exec(initial.sql);
    database
      .prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (1, 'create_books', ?)")
      .run("2026-12-25T10:00:00.000Z");
    database
      .prepare(
        "INSERT INTO books (id, title, type, status, tags, added_on) VALUES ('legacy', 'Livre existant', 'novel', 'to-read', '[]', '2026-12-24')",
      )
      .run();

    migrate(database);

    const book = database
      .prepare("SELECT title, library_id FROM books WHERE id = 'legacy'")
      .get() as { title: string; library_id: string | null };
    expect(book).toEqual({ title: "Livre existant", library_id: null });
    const versions = database.prepare("SELECT version FROM schema_migrations ORDER BY version").all() as Array<{
      version: number;
    }>;
    expect(versions).toEqual(MIGRATIONS.map((migration) => ({ version: migration.version })));
  });

  it("migre une base v2 en conservant les bibliothèques et leur suivi de lecture", () => {
    const database = freshDb();
    const initial = MIGRATIONS.find((migration) => migration.version === 1);
    const accounts = MIGRATIONS.find((migration) => migration.version === 2);
    if (!initial || !accounts) throw new Error("Migrations v1 et v2 attendues.");
    database.exec(
      "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
    );
    database.exec(initial.sql);
    database
      .prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (1, 'create_books', ?)")
      .run("2026-12-25T10:00:00.000Z");
    database.exec(accounts.sql);
    database
      .prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (2, 'create_accounts_and_libraries', ?)")
      .run("2026-12-25T10:00:00.000Z");
    database
      .prepare(
        "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('u1', 'albert@exemple.fr', 'Albert', 'hash', '2026-12-25T10:00:00.000Z')",
      )
      .run();
    database
      .prepare(
        "INSERT INTO libraries (id, owner_id, name, created_at) VALUES ('l1', 'u1', 'Mon carnet', '2026-12-25T10:00:00.000Z')",
      )
      .run();
    database
      .prepare(
        "INSERT INTO books (id, library_id, title, type, status, rating, review, tags, added_on, started_on, finished_on) VALUES ('b1', 'l1', 'Dune', 'novel', 'read', 5, 'Relu', '[]', '2026-12-20', '2026-12-21', '2026-12-24')",
      )
      .run();
    database
      .prepare(
        "INSERT INTO books (id, library_id, title, type, status, tags, added_on) VALUES ('orphelin', NULL, 'Sans bibliothèque', 'novel', 'reading', '[]', '2026-12-20')",
      )
      .run();

    migrate(database);

    expect(
      database
        .prepare("SELECT library_id, user_id, role, joined_at FROM library_members")
        .all(),
    ).toEqual([
      { library_id: "l1", user_id: "u1", role: "owner", joined_at: "2026-12-25T10:00:00.000Z" },
    ]);
    expect(
      database
        .prepare("SELECT book_id, user_id, status, rating, review, started_on, finished_on FROM book_reads")
        .all(),
    ).toEqual([
      {
        book_id: "b1",
        user_id: "u1",
        status: "read",
        rating: 5,
        review: "Relu",
        started_on: "2026-12-21",
        finished_on: "2026-12-24",
      },
    ]);
    const location = database
      .prepare("SELECT location_id FROM books WHERE id = 'b1'")
      .get() as { location_id: string | null };
    expect(location).toEqual({ location_id: null });
  });

  it("migre les types de livres existants en tags sans doublon", () => {
    const database = freshDb();
    const upToSix = MIGRATIONS.filter((migration) => migration.version <= 6);
    database.exec(
      "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
    );
    const recordMigration = database.prepare(
      "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
    );
    for (const migration of upToSix) {
      database.exec(migration.sql);
      recordMigration.run(migration.version, migration.name, "2026-12-25T10:00:00.000Z");
    }
    const insertBook = database.prepare(
      "INSERT INTO books (id, title, type, status, tags, added_on) VALUES (?, ?, ?, 'to-read', ?, '2026-12-25')",
    );
    insertBook.run("b1", "Roman", "novel", '["science-fiction"]');
    insertBook.run("b2", "BD", "comic", '["bd"]');
    insertBook.run("b3", "Manga", "manga", '["Manga"]');
    insertBook.run("b4", "Essai", "essay", "[]");
    insertBook.run("b5", "Autre", "other", "[]");

    migrate(database);

    const tagsById = Object.fromEntries(
      (database.prepare("SELECT id, tags FROM books ORDER BY id").all() as Array<{ id: string; tags: string }>)
        .map((row) => [row.id, JSON.parse(row.tags) as string[]]),
    );
    expect(tagsById).toEqual({
      b1: ["science-fiction", "roman"],
      b2: ["bd"],
      b3: ["Manga"],
      b4: ["essai"],
      b5: ["autre"],
    });
  });

  it("active les clés étrangères et refuse une bibliothèque inexistante", () => {
    const database = freshDb();
    migrate(database);
    const foreignKeys = database.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number };
    expect(foreignKeys.foreign_keys).toBe(1);
    expect(() =>
      database
        .prepare(
          "INSERT INTO books (id, library_id, title, type, status, tags, added_on) VALUES ('b1', 'inconnue', 'Titre', 'novel', 'to-read', '[]', '2026-12-25')",
        )
        .run(),
    ).toThrow();
  });

  it("attribue une bibliothèque par défaut aux comptes existants sans modifier les bibliothèques", () => {
    const database = freshDb();
    const upToSeven = MIGRATIONS.filter((migration) => migration.version <= 7);
    database.exec(
      "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
    );
    const recordMigration = database.prepare(
      "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
    );
    for (const migration of upToSeven) {
      database.exec(migration.sql);
      recordMigration.run(migration.version, migration.name, "2026-12-25T10:00:00.000Z");
    }
    const insertUser = database.prepare(
      "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, 'hash', '2026-12-25T10:00:00.000Z')",
    );
    insertUser.run("u1", "albert@exemple.fr", "Albert Camus");
    insertUser.run("u2", "camille@exemple.fr", "Camille Claudel");
    const insertLibrary = database.prepare(
      "INSERT INTO libraries (id, owner_id, name, created_at) VALUES (?, ?, ?, ?)",
    );
    insertLibrary.run("shared", "u2", "Partagée", "2026-12-20T10:00:00.000Z");
    insertLibrary.run("l1", "u1", "Mon carnet", "2026-12-25T10:00:00.000Z");
    insertLibrary.run("l2", "u1", "Romans", "2026-12-26T10:00:00.000Z");
    const insertMember = database.prepare(
      "INSERT INTO library_members (library_id, user_id, role, joined_at) VALUES (?, ?, ?, '2026-12-25T10:00:00.000Z')",
    );
    insertMember.run("l1", "u1", "owner");
    insertMember.run("l2", "u1", "owner");
    insertMember.run("shared", "u1", "member");
    insertMember.run("shared", "u2", "owner");

    migrate(database);

    const defaults = database
      .prepare("SELECT id, default_library_id FROM users ORDER BY id")
      .all() as Array<{ id: string; default_library_id: string | null }>;
    expect(defaults).toEqual([
      { id: "u1", default_library_id: "l1" },
      { id: "u2", default_library_id: "shared" },
    ]);
    const count = database
      .prepare("SELECT COUNT(*) AS count FROM libraries")
      .get() as { count: number };
    expect(count.count).toBe(3);
    const columns = database
      .prepare("SELECT name FROM pragma_table_info('users')")
      .all() as Array<{ name: string }>;
    expect(columns.map((column) => column.name)).toContain("default_library_id");
  });

  it("ajoute le marqueur de reprise des livres existants sans les modifier", () => {
    const database = freshDb();
    const upToEight = MIGRATIONS.filter((migration) => migration.version <= 8);
    database.exec(
      "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
    );
    const recordMigration = database.prepare(
      "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
    );
    for (const migration of upToEight) {
      database.exec(migration.sql);
      recordMigration.run(migration.version, migration.name, "2026-12-25T10:00:00.000Z");
    }
    database
      .prepare(
        "INSERT INTO books (id, title, type, status, isbn, tags, added_on) VALUES ('legacy', 'Livre existant', 'novel', 'to-read', '9782070360420', '[]', '2026-12-24')",
      )
      .run();

    migrate(database);

    const row = database
      .prepare("SELECT title, isbn, enrichment_checked_at FROM books WHERE id = 'legacy'")
      .get() as { title: string; isbn: string; enrichment_checked_at: string | null };
    expect(row).toEqual({
      title: "Livre existant",
      isbn: "9782070360420",
      enrichment_checked_at: null,
    });
  });

  it("ajoute les prêts sans modifier les livres et n'autorise qu'un prêt actif par livre", () => {
    const database = freshDb();
    const upToNine = MIGRATIONS.filter((migration) => migration.version <= 9);
    database.exec(
      "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
    );
    const recordMigration = database.prepare(
      "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
    );
    for (const migration of upToNine) {
      database.exec(migration.sql);
      recordMigration.run(migration.version, migration.name, "2026-12-25T10:00:00.000Z");
    }
    database
      .prepare(
        "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('u1', 'a@exemple.fr', 'Albert', 'hash', '2026-12-25T10:00:00.000Z')",
      )
      .run();
    database
      .prepare(
        "INSERT INTO libraries (id, owner_id, name, created_at) VALUES ('l1', 'u1', 'Mon carnet', '2026-12-25T10:00:00.000Z')",
      )
      .run();
    database
      .prepare(
        "INSERT INTO books (id, library_id, title, type, status, tags, added_on) VALUES ('b1', 'l1', 'Dune', 'novel', 'to-read', '[]', '2026-12-24')",
      )
      .run();

    migrate(database);

    const row = database
      .prepare("SELECT title, tags FROM books WHERE id = 'b1'")
      .get() as { title: string; tags: string };
    expect(row).toEqual({ title: "Dune", tags: "[]" });
    const insertLoan = database.prepare(
      "INSERT INTO book_loans (id, book_id, direction, counterparty, loaned_on, returned_on) VALUES (?, 'b1', 'lent', 'Marie', '2026-12-25', ?)",
    );
    insertLoan.run("loan-1", null);
    expect(() => insertLoan.run("loan-2", null)).toThrow();
    insertLoan.run("loan-3", "2026-12-26");
    const returned = database
      .prepare("SELECT id FROM book_loans WHERE returned_on IS NOT NULL")
      .all() as Array<{ id: string }>;
    expect(returned).toEqual([{ id: "loan-3" }]);
  });
});
