import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import type { Book } from "../../domain/types.js";
import { buildApp } from "../app.js";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { SqliteBooksRepository } from "./repository.js";

let app: FastifyInstance | null = null;
let db: SqliteDatabase | null = null;
let idCounter = 0;
let today = "2026-12-25";

async function setup(): Promise<FastifyInstance> {
  db = openDatabase(":memory:");
  migrate(db);
  idCounter = 0;
  today = "2026-12-25";
  app = buildApp({
    books: new SqliteBooksRepository(db),
    metadata: { search: async () => [] },
    today: () => today,
    newId: () => `id-${++idCounter}`,
  });
  await app.ready();
  return app;
}

afterEach(async () => {
  await app?.close();
  app = null;
  db?.close();
  db = null;
});

describe("API /api/books", () => {
  it("crée un livre complet et le renvoie", async () => {
    const server = await setup();
    const response = await server.inject({
      method: "POST",
      url: "/api/books",
      payload: {
        title: "Dune",
        author: "Frank Herbert",
        isbn: "9782266307307",
        type: "novel",
        status: "reading",
        tags: [" SF ", "classique", "sf"],
        description: "  Un désert.  ",
        cover: "https://covers.openlibrary.org/b/id/1-L.jpg",
      },
    });
    expect(response.statusCode).toBe(201);
    const created = response.json() as Book;
    expect(created).toMatchObject({
      id: "id-1",
      title: "Dune",
      author: "Frank Herbert",
      isbn: "9782266307307",
      type: "novel",
      status: "reading",
      rating: null,
      review: null,
      description: "Un désert.",
      tags: ["sf", "classique"],
      cover: "https://covers.openlibrary.org/b/id/1-L.jpg",
      addedOn: "2026-12-25",
      startedOn: "2026-12-25",
      finishedOn: null,
    });
  });

  it("applique les valeurs par défaut", async () => {
    const server = await setup();
    const response = await server.inject({ method: "POST", url: "/api/books", payload: { title: "Livre nu" } });
    expect(response.statusCode).toBe(201);
    const created = response.json() as Book;
    expect(created).toMatchObject({
      id: "id-1",
      title: "Livre nu",
      author: "",
      isbn: null,
      type: "novel",
      status: "to-read",
      rating: null,
      review: null,
      description: null,
      tags: [],
      cover: null,
      addedOn: "2026-12-25",
      startedOn: null,
      finishedOn: null,
    });
  });

  it("date la fin quand le statut initial est Lu", async () => {
    const server = await setup();
    const response = await server.inject({
      method: "POST",
      url: "/api/books",
      payload: { title: "Livre lu", status: "read" },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ startedOn: null, finishedOn: "2026-12-25" });
  });

  it("liste les livres du plus récent au plus ancien et ignore les inconnus", async () => {
    const server = await setup();
    await server.inject({ method: "POST", url: "/api/books", payload: { title: "Premier" } });
    await server.inject({ method: "POST", url: "/api/books", payload: { title: "Deuxième" } });

    const list = await server.inject({ method: "GET", url: "/api/books" });
    expect(list.statusCode).toBe(200);
    const books = list.json() as Book[];
    expect(books.map((book) => book.title)).toEqual(["Deuxième", "Premier"]);

    const found = await server.inject({ method: "GET", url: "/api/books/id-1" });
    expect(found.statusCode).toBe(200);
    expect((found.json() as Book).title).toBe("Premier");

    const missing = await server.inject({ method: "GET", url: "/api/books/id-999" });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: "Livre introuvable : id-999." });
  });

  it("refuse les créations invalides avec une erreur JSON", async () => {
    const server = await setup();
    const invalidPayloads = [
      {},
      { title: "   " },
      { title: "Titre", type: "film" },
      { title: "Titre", status: "finished" },
      { title: "Titre", rating: 6 },
      { title: "Titre", cover: "pas-une-url" },
      { title: "Titre", inconnu: true },
      { title: "Titre", tags: Array.from({ length: 31 }, (_, index) => `tag-${index}`) },
    ];

    for (const payload of invalidPayloads) {
      const response = await server.inject({ method: "POST", url: "/api/books", payload });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error: expect.any(String) });
    }

    const empty = await server.inject({ method: "GET", url: "/api/books" });
    expect(empty.json()).toEqual([]);
  });

  it("refuse un identifiant vide après nettoyage", async () => {
    const server = await setup();
    const response = await server.inject({ method: "GET", url: "/api/books/%20%20" });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: expect.stringContaining("id") });
  });

  it("modifie un livre et applique les règles de dates", async () => {
    const server = await setup();
    const created = await server.inject({
      method: "POST",
      url: "/api/books",
      payload: { title: "Dune", author: "Frank Herbert", status: "reading", rating: 5, review: "Bien" },
    });
    const book = created.json() as Book;
    today = "2026-12-26";
    const updated = await server.inject({
      method: "PATCH",
      url: `/api/books/${book.id}`,
      payload: {
        status: "read",
        rating: 4,
        review: "  Très bien  ",
        tags: ["Classique", "classique", "SF"],
        isbn: "9782266307307",
        description: "  Résumé  ",
        author: "Frank Herbert",
        type: "novel",
      },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({
      status: "read",
      startedOn: "2026-12-25",
      finishedOn: "2026-12-26",
      rating: 4,
      review: "Très bien",
      tags: ["classique", "sf"],
      isbn: "9782266307307",
      description: "Résumé",
    });
  });

  it("refuse les modifications invalides ou introuvables", async () => {
    const server = await setup();
    const created = await server.inject({ method: "POST", url: "/api/books", payload: { title: "Dune" } });
    const id = (created.json() as Book).id;

    const empty = await server.inject({ method: "PATCH", url: `/api/books/${id}`, payload: {} });
    expect(empty.statusCode).toBe(400);
    expect(empty.json()).toMatchObject({ error: expect.any(String) });

    const invalid = await server.inject({ method: "PATCH", url: `/api/books/${id}`, payload: { rating: 0 } });
    expect(invalid.statusCode).toBe(400);

    const unknownField = await server.inject({ method: "PATCH", url: `/api/books/${id}`, payload: { foo: "bar" } });
    expect(unknownField.statusCode).toBe(400);

    const missing = await server.inject({
      method: "PATCH",
      url: "/api/books/id-999",
      payload: { title: "Nouveau" },
    });
    expect(missing.statusCode).toBe(404);
  });

  it("supprime un livre", async () => {
    const server = await setup();
    const created = await server.inject({ method: "POST", url: "/api/books", payload: { title: "Dune" } });
    const id = (created.json() as Book).id;

    const deleted = await server.inject({ method: "DELETE", url: `/api/books/${id}` });
    expect(deleted.statusCode).toBe(204);

    const list = await server.inject({ method: "GET", url: "/api/books" });
    expect(list.json()).toEqual([]);

    const missing = await server.inject({ method: "DELETE", url: `/api/books/${id}` });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: `Livre introuvable : ${id}.` });
  });
});
