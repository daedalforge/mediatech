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
});
