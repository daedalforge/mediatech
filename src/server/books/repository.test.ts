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

function setup(): SqliteBooksRepository {
  db = openDatabase(":memory:");
  migrate(db);
  return new SqliteBooksRepository(db);
}

function makeBook(id: string, title = "Dune") {
  return createBook(
    {
      id,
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
    const repository = setup();
    const book = makeBook("b1");
    repository.insert(book);
    expect(repository.list()).toEqual([book]);
    expect(repository.findById("b1")).toEqual(book);
    expect(repository.findById("absent")).toBeNull();
    expect(book.tags).toEqual(["science-fiction", "classique"]);
  });

  it("trie par insertion la plus récente", () => {
    const repository = setup();
    repository.insert(makeBook("b1", "Premier"));
    repository.insert(makeBook("b2", "Deuxième"));
    expect(repository.list().map((book) => book.id)).toEqual(["b2", "b1"]);
  });

  it("met à jour un livre existant", () => {
    const repository = setup();
    const book = makeBook("b1");
    repository.insert(book);
    const updated = updateBook(
      book,
      { status: "reading", rating: 4, tags: ["classique"], title: "Nouveau titre" },
      "2026-12-26",
    );
    repository.update(updated);
    expect(repository.findById("b1")).toEqual(updated);
    expect(repository.list()).toHaveLength(1);
  });

  it("supprime un livre et indique s'il existait", () => {
    const repository = setup();
    repository.insert(makeBook("b1"));
    expect(repository.delete("b1")).toBe(true);
    expect(repository.delete("b1")).toBe(false);
    expect(repository.list()).toEqual([]);
  });

  it("refuse un identifiant déjà présent", () => {
    const repository = setup();
    repository.insert(makeBook("b1"));
    expect(() => repository.insert(makeBook("b1"))).toThrow();
  });
});
