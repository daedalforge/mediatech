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
  db.prepare(
    "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('u2', 'c@exemple.fr', 'Camille', 'hash', '2026-12-26T10:00:00.000Z')",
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
    repository.insert(book, "u1");
    expect(repository.list("l1", "u1")).toEqual([book]);
    expect(repository.findById("l1", "b1", "u1")).toEqual(book);
    expect(repository.findById("l1", "absent", "u1")).toBeNull();
    expect(book.tags).toEqual(["science-fiction", "classique"]);
  });

  it("trie par insertion la plus récente", () => {
    const { repository } = setup();
    repository.insert(makeBook("b1", "Premier"), "u1");
    repository.insert(makeBook("b2", "Deuxième"), "u1");
    expect(repository.list("l1", "u1").map((book) => book.id)).toEqual(["b2", "b1"]);
  });

  it("met à jour un livre existant", () => {
    const { repository } = setup();
    const book = makeBook("b1");
    repository.insert(book, "u1");
    const updated = updateBook(
      book,
      { status: "reading", rating: 4, tags: ["classique"], title: "Nouveau titre" },
      "2026-12-26",
    );
    repository.update(updated, "u1");
    expect(repository.findById("l1", "b1", "u1")).toEqual(updated);
    expect(repository.list("l1", "u1")).toHaveLength(1);
  });

  it("supprime un livre et indique s'il existait", () => {
    const { repository } = setup();
    repository.insert(makeBook("b1"), "u1");
    expect(repository.delete("l1", "b1")).toBe(true);
    expect(repository.delete("l1", "b1")).toBe(false);
    expect(repository.list("l1", "u1")).toEqual([]);
  });

  it("refuse un identifiant déjà présent", () => {
    const { repository } = setup();
    repository.insert(makeBook("b1"), "u1");
    expect(() => repository.insert(makeBook("b1"), "u1")).toThrow();
  });

  it("cloisonne les livres par bibliothèque", () => {
    const { repository } = setup();
    const book = makeBook("b1");
    repository.insert(book, "u1");
    expect(repository.list("l2", "u1")).toEqual([]);
    expect(repository.findById("l2", "b1", "u1")).toBeNull();
    expect(repository.delete("l2", "b1")).toBe(false);
    repository.update({ ...book, libraryId: "l2", title: "Déplacé" }, "u1");
    expect(repository.findById("l1", "b1", "u1")?.title).toBe("Dune");
    expect(repository.findById("l2", "b1", "u1")).toBeNull();
  });

  it("refuse une bibliothèque inexistante", () => {
    const { repository } = setup();
    expect(() => repository.insert(makeBook("b1", "Dune", "inconnue"), "u1")).toThrow();
  });

  it("marque les nouveaux livres comme déjà repris et ne les renvoie pas à la reprise", () => {
    const { repository } = setup();
    repository.insert(makeBook("b1"), "u1");
    expect(repository.listEnrichmentCandidates()).toEqual([]);
  });

  it("ne renvoie que les livres avec ISBN dont la reprise n’a pas encore été faite", () => {
    const { repository, database } = setup();
    repository.insert(makeBook("b1", "Avec ISBN"), "u1");
    repository.insert({ ...makeBook("b2", "Sans ISBN"), isbn: null }, "u1");
    repository.insert(makeBook("b3", "Déjà repris"), "u1");
    database.prepare("UPDATE books SET enrichment_checked_at = NULL").run();
    database
      .prepare("UPDATE books SET enrichment_checked_at = '2026-12-26T10:00:00.000Z' WHERE id = 'b3'")
      .run();
    expect(repository.listEnrichmentCandidates().map((book) => book.id)).toEqual(["b1"]);
  });

  it("complète les champs bibliographiques sans modifier le suivi de lecture", () => {
    const { repository, database } = setup();
    const book = makeBook("b1");
    repository.insert(book, "u1");
    database
      .prepare("UPDATE books SET enrichment_checked_at = NULL, author = '', description = NULL, tags = '[]', cover = NULL WHERE id = 'b1'")
      .run();
    const readBefore = database
      .prepare("SELECT * FROM book_reads WHERE book_id = 'b1' AND user_id = 'u1'")
      .get();

    repository.saveEnrichment(
      "b1",
      {
        author: "Albert Camus",
        description: "Une épidémie à Oran.",
        tags: ["roman", "classique"],
        cover: "/api/covers/isbn/9782266307307",
      },
      "2026-12-26T10:05:00.000Z",
    );

    expect(repository.findById("l1", "b1", "u1")).toMatchObject({
      author: "Albert Camus",
      description: "Une épidémie à Oran.",
      tags: ["roman", "classique"],
      cover: "/api/covers/isbn/9782266307307",
      status: "read",
      rating: 5,
      review: "Bien",
    });
    expect(
      database.prepare("SELECT * FROM book_reads WHERE book_id = 'b1' AND user_id = 'u1'").get(),
    ).toEqual(readBefore);
    expect(repository.listEnrichmentCandidates()).toEqual([]);
  });

  it("ne touche à rien quand la reprise n’a ni champs ni marqueur à enregistrer", () => {
    const { repository } = setup();
    const book = makeBook("b1");
    repository.insert(book, "u1");
    repository.saveEnrichment("b1", null, null);
    expect(repository.findById("l1", "b1", "u1")).toEqual(book);
  });

  it("ne remplace pas une valeur saisie entre-temps et fusionne les tags avec les tags courants", () => {
    const { repository, database } = setup();
    repository.insert(makeBook("b1", "Livre modifié entre-temps", "l1"), "u1");
    database
      .prepare(
        "UPDATE books SET enrichment_checked_at = NULL, author = 'Auteur saisi', description = NULL, tags = '[\"roman\"]', cover = NULL WHERE id = 'b1'",
      )
      .run();

    repository.saveEnrichment(
      "b1",
      {
        author: "Auteur fournisseur",
        description: "Description fournisseur",
        tags: ["roman", "science-fiction"],
        cover: "/api/covers/isbn/9782266307307",
      },
      "2026-12-26T10:05:00.000Z",
    );

    expect(repository.findById("l1", "b1", "u1")).toMatchObject({
      author: "Auteur saisi",
      description: "Description fournisseur",
      tags: ["roman", "science-fiction"],
      cover: "/api/covers/isbn/9782266307307",
    });
  });
});
