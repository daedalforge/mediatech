import { afterEach, describe, expect, it, vi } from "vitest";
import { createBook } from "../../domain/library.js";
import type { Book } from "../../domain/types.js";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { SqliteCoverCacheRepository } from "../covers/repository.js";
import { CoverService, type CoverFetch } from "../covers/service.js";
import type { BookMetadata } from "../../shared/api.js";
import { enrichExistingBooks } from "./enrichment.js";
import { SqliteBooksRepository } from "./repository.js";

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

const TODAY = "2026-12-25";
const SOURCE: BookMetadata = {
  title: "La Peste",
  author: "Albert Camus",
  isbn: "9782070360420",
  description: "Une épidémie à Oran.",
  tags: ["roman", "classique"],
  cover: null,
};

function makeBook(overrides: Partial<Book> = {}): Book {
  return createBook(
    {
      id: "b1",
      libraryId: "l1",
      title: "La Peste",
      author: "",
      isbn: "9782070360420",
      ...overrides,
    },
    TODAY,
  );
}

function setup(options: {
  readonly metadata?: { search: (query: string) => Promise<BookMetadata[]> };
  readonly coverFetch?: CoverFetch;
  readonly book?: Book;
}) {
  db = openDatabase(":memory:");
  migrate(db);
  db.prepare(
    "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('u1', 'a@exemple.fr', 'Albert', 'hash', '2026-12-26T10:00:00.000Z')",
  ).run();
  db.prepare(
    "INSERT INTO libraries (id, owner_id, name, created_at) VALUES ('l1', 'u1', 'Mon carnet', '2026-12-26T10:00:00.000Z')",
  ).run();
  const books = new SqliteBooksRepository(db);
  const book = options.book ?? makeBook();
  books.insert(book, "u1");
  db.prepare("UPDATE books SET enrichment_checked_at = NULL").run();
  const covers = new CoverService(new SqliteCoverCacheRepository(db), {
    now: () => new Date("2026-12-26T10:00:00.000Z"),
    fetch: options.coverFetch ?? missingCoverFetch(),
  });
  const metadata = options.metadata ?? { search: async () => [SOURCE] };
  return { books, covers, metadata };
}

function imageResponse() {
  return new Response(new Uint8Array([1, 2, 3]), {
    status: 200,
    headers: { "content-type": "image/jpeg" },
  });
}

function missingCoverFetch(): CoverFetch {
  return async () => new Response(null, { status: 404 });
}

describe("enrichExistingBooks", () => {
  it("complète un livre existant puis marque sa reprise comme faite", async () => {
    const search = vi.fn(async () => [SOURCE]);
    const { books, covers, metadata } = setup({
      metadata: { search },
      coverFetch: async () => imageResponse(),
    });

    const summary = await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
      concurrency: 1,
    });

    expect(summary).toEqual({ candidates: 1, checked: 1, updated: 1, failed: 0 });
    expect(search).toHaveBeenCalledWith("9782070360420");
    expect(books.findById("l1", "b1", "u1")).toMatchObject({
      author: "Albert Camus",
      description: "Une épidémie à Oran.",
      tags: ["roman", "classique"],
      cover: "/api/covers/isbn/9782070360420",
    });
    expect(books.listEnrichmentCandidates()).toEqual([]);
  });

  it("ne récupère que la couverture quand le reste est déjà renseigné", async () => {
    const search = vi.fn(async () => [SOURCE]);
    const { books, covers, metadata } = setup({
      metadata: { search },
      coverFetch: async () => imageResponse(),
      book: makeBook({
        author: "Auteur saisi",
        description: "Résumé saisi",
        tags: ["roman"],
      }),
    });

    await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
    });

    expect(search).not.toHaveBeenCalled();
    expect(books.findById("l1", "b1", "u1")).toMatchObject({
      author: "Auteur saisi",
      description: "Résumé saisi",
      tags: ["roman"],
      cover: "/api/covers/isbn/9782070360420",
    });
  });

  it("marque la reprise sans appel réseau pour un livre complet", async () => {
    const search = vi.fn(async () => [SOURCE]);
    const coverFetch = vi.fn(async () => imageResponse());
    const { books, covers, metadata } = setup({
      metadata: { search },
      coverFetch,
      book: makeBook({
        author: "Auteur saisi",
        description: "Résumé saisi",
        tags: ["roman"],
        cover: "/api/covers/uploads/1",
      }),
    });

    const summary = await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
    });

    expect(summary).toEqual({ candidates: 1, checked: 1, updated: 0, failed: 0 });
    expect(search).not.toHaveBeenCalled();
    expect(coverFetch).not.toHaveBeenCalled();
    expect(books.listEnrichmentCandidates()).toEqual([]);
  });

  it("garde la reprise à refaire si le fournisseur de métadonnées est en panne", async () => {
    const { books, covers, metadata } = setup({
      metadata: { search: async () => Promise.reject(new Error("Panne métadonnées.")) },
      coverFetch: async () => imageResponse(),
    });

    const summary = await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
    });

    expect(summary).toEqual({ candidates: 1, checked: 0, updated: 1, failed: 1 });
    expect(books.findById("l1", "b1", "u1")).toMatchObject({
      cover: "/api/covers/isbn/9782070360420",
      author: "",
    });
    expect(books.listEnrichmentCandidates().map((book) => book.id)).toEqual(["b1"]);
  });

  it("garde la reprise à refaire si toutes les sources de couvertures sont en panne", async () => {
    const { books, covers, metadata } = setup({
      coverFetch: async () => Promise.reject(new Error("Panne couvertures.")),
    });

    const summary = await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
    });

    expect(summary).toEqual({ candidates: 1, checked: 0, updated: 1, failed: 1 });
    expect(books.findById("l1", "b1", "u1")).toMatchObject({
      author: "Albert Camus",
      description: "Une épidémie à Oran.",
      cover: null,
    });
    expect(books.listEnrichmentCandidates().map((book) => book.id)).toEqual(["b1"]);
  });

  it("considère une absence confirmée de couverture comme une reprise terminée", async () => {
    const { books, covers, metadata } = setup({ coverFetch: missingCoverFetch() });

    const summary = await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
    });

    expect(summary).toEqual({ candidates: 1, checked: 1, updated: 1, failed: 0 });
    expect(books.findById("l1", "b1", "u1")?.cover).toBeNull();
    expect(books.listEnrichmentCandidates()).toEqual([]);
  });

  it("ignore un ISBN invalide en marquant la reprise comme faite sans appel externe", async () => {
    const search = vi.fn(async () => [SOURCE]);
    const coverFetch = vi.fn(async () => imageResponse());
    const { books, covers, metadata } = setup({
      metadata: { search },
      coverFetch,
      book: makeBook({ isbn: "pas-un-isbn" }),
    });

    const summary = await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
    });

    expect(summary).toEqual({ candidates: 1, checked: 1, updated: 0, failed: 0 });
    expect(search).not.toHaveBeenCalled();
    expect(coverFetch).not.toHaveBeenCalled();
    expect(books.listEnrichmentCandidates()).toEqual([]);
  });

  it("choisit le résultat dont l’ISBN correspond et traite plusieurs livres", async () => {
    const search = vi.fn(async () => [
      { ...SOURCE, isbn: "9782266307307", title: "Autre édition" },
      SOURCE,
    ]);
    const { books, covers, metadata } = setup({ metadata: { search } });
    books.insert(makeBook({ id: "b2", title: "Dune", isbn: "9782266307307" }), "u1");
    db?.prepare("UPDATE books SET enrichment_checked_at = NULL").run();

    const summary = await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
      concurrency: 2,
    });

    expect(summary.candidates).toBe(2);
    expect(summary.updated).toBe(2);
    expect(books.findById("l1", "b1", "u1")).toMatchObject({ author: "Albert Camus" });
    expect(books.findById("l1", "b2", "u1")).toMatchObject({ author: "Albert Camus" });
  });

  it("traite une description ou une couverture vide comme manquante", async () => {
    const search = vi.fn(async () => [SOURCE]);
    const { books, covers, metadata } = setup({
      metadata: { search },
      coverFetch: async () => imageResponse(),
      book: makeBook({ author: "Auteur saisi", tags: ["roman"] }),
    });
    db?.prepare("UPDATE books SET description = '   ', cover = '  ' WHERE id = 'b1'").run();

    const summary = await enrichExistingBooks({
      books,
      metadata,
      covers,
      now: () => new Date("2026-12-26T10:00:00.000Z"),
    });

    expect(search).toHaveBeenCalled();
    expect(summary.updated).toBe(1);
    expect(books.findById("l1", "b1", "u1")).toMatchObject({
      description: "Une épidémie à Oran.",
      cover: "/api/covers/isbn/9782070360420",
    });
  });
});
