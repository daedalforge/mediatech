import { afterEach, describe, expect, it } from "vitest";
import { createBook, updateBook } from "../../domain/library.js";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { SqliteBooksRepository } from "./repository.js";

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function setup(): { repository: SqliteBooksRepository; database: SqliteDatabase } {
  db = openDatabase(":memory:");
  migrate(db);
  db.prepare(
    "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('u1', 'a@exemple.fr', 'Albert', 'hash', '2026-12-26T10:00:00.000Z')",
  ).run();
  const insertLibrary = db.prepare(
    "INSERT INTO libraries (id, owner_id, name, created_at) VALUES (?, 'u1', ?, '2026-12-26T10:00:00.000Z')",
  );
  insertLibrary.run("l1", "Romans");
  insertLibrary.run("l2", "BD");
  return { repository: new SqliteBooksRepository(db), database: db };
}

function makeBook(id: string, title = "Dune", libraryId = "l1") {
  return createBook(
    {
      id,
      libraryId,
      title,
      author: "Frank Herbert",
      type: "novel",
      status: "read",
      rating: 5,
      review: "Bien",
      isbn: "9782266307307",
      description: "Un désert.",
      tags: [" Science-fiction ", "classique", "science-fiction"],
      cover: "https://covers.openlibrary.org/b/id/1-L.jpg",
    },
    "2026-12-25",
  );
}

describe("SqliteBooksRepository", () => {
  it("insère, relit et retrouve un livre avec tous ses champs", () => {
    const { repository } = setup();
    const book = makeBook("b1");
    repository.insert(book);
    expect(repository.list("l1")).toEqual([book]);
    expect(repository.findById("l1", "b1")).toEqual(book);
    expect(repository.findById("l1", "absent")).toBeNull();
    expect(book.tags).toEqual(["science-fiction", "classique"]);
  });

  it("trie par insertion la plus récente", () => {
    const { repository } = setup();
    repository.insert(makeBook("b1", "Premier"));
    repository.insert(makeBook("b2", "Deuxième"));
    expect(repository.list("l1").map((book) => book.id)).toEqual(["b2", "b1"]);
  });

  it("met à jour un livre existant", () => {
    const { repository } = setup();
    const book = makeBook("b1");
    repository.insert(book);
    const updated = updateBook(
      book,
      { status: "reading", rating: 4, tags: ["classique"], title: "Nouveau titre" },
      "2026-12-26",
    );
    repository.update(updated);
    expect(repository.findById("l1", "b1")).toEqual(updated);
    expect(repository.list("l1")).toHaveLength(1);
  });

  it("supprime un livre et indique s'il existait", () => {
    const { repository } = setup();
    repository.insert(makeBook("b1"));
    expect(repository.delete("l1", "b1")).toBe(true);
    expect(repository.delete("l1", "b1")).toBe(false);
    expect(repository.list("l1")).toEqual([]);
  });

  it("refuse un identifiant déjà présent", () => {
    const { repository } = setup();
    repository.insert(makeBook("b1"));
    expect(() => repository.insert(makeBook("b1"))).toThrow();
  });

  it("cloisonne les livres par bibliothèque", () => {
    const { repository } = setup();
    const book = makeBook("b1");
    repository.insert(book);
    expect(repository.list("l2")).toEqual([]);
    expect(repository.findById("l2", "b1")).toBeNull();
    expect(repository.delete("l2", "b1")).toBe(false);
    repository.update({ ...book, libraryId: "l2", title: "Déplacé" });
    expect(repository.findById("l1", "b1")?.title).toBe("Dune");
    expect(repository.findById("l2", "b1")).toBeNull();
  });

  it("refuse une bibliothèque inexistante", () => {
    const { repository } = setup();
    expect(() => repository.insert(makeBook("b1", "Dune", "inconnue"))).toThrow();
  });
});
