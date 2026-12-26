import { afterEach, describe, expect, it } from "vitest";
import type { Book, Library } from "../../domain/types.js";
import {
  createLibraryForTest,
  createTestServer,
  registerAccount,
  type TestServer,
} from "../../test/server.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

interface TestContext {
  readonly server: TestServer;
  readonly cookie: string;
  readonly libraryId: string;
  readonly today: { value: string };
}

async function setup(libraryName?: string): Promise<TestContext> {
  const today = { value: "2026-12-25" };
  server = createTestServer({ today: () => today.value });
  const account = await registerAccount(server);
  if (libraryName) await createLibraryForTest(server, account.cookie, libraryName);
  const libraries = await server.app.inject({
    method: "GET",
    url: "/api/libraries",
    headers: { cookie: account.cookie },
  });
  const libraryId = (libraries.json() as Library[])[0]?.id;
  if (!libraryId) throw new Error("Bibliothèque de test absente.");
  return { server, cookie: account.cookie, libraryId, today };
}

function bookUrl(context: TestContext, bookId?: string): string {
  const base = `/api/libraries/${context.libraryId}/books`;
  return bookId ? `${base}/${bookId}` : base;
}

const UPLOAD_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function uploadCover(
  context: TestContext,
  libraryId: string,
): Promise<string> {
  const response = await context.server.app.inject({
    method: "POST",
    url: `/api/libraries/${libraryId}/covers`,
    headers: { cookie: context.cookie, "content-type": "application/octet-stream" },
    payload: UPLOAD_BYTES,
  });
  expect(response.statusCode).toBe(201);
  return (response.json() as { cover: string }).cover;
}

describe("API /api/libraries/:libraryId/books", () => {
  it("crée un livre complet dans la bibliothèque et le renvoie", async () => {
    const context = await setup();
    const response = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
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
      libraryId: context.libraryId,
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
    expect(typeof created.id).toBe("string");
  });

  it("applique les valeurs par défaut", async () => {
    const context = await setup();
    const response = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Livre nu" },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      libraryId: context.libraryId,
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
    const context = await setup();
    const response = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Livre lu", status: "read" },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ startedOn: null, finishedOn: "2026-12-25" });
  });

  it("liste les livres du plus récent au plus ancien et ignore les inconnus", async () => {
    const context = await setup();
    const post = (title: string) =>
      context.server.app.inject({
        method: "POST",
        url: bookUrl(context),
        headers: { cookie: context.cookie },
        payload: { title },
      });
    const first = (await post("Premier")).json() as Book;
    await post("Deuxième");

    const list = await context.server.app.inject({
      method: "GET",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
    });
    expect(list.statusCode).toBe(200);
    expect((list.json() as Book[]).map((book) => book.title)).toEqual(["Deuxième", "Premier"]);

    const found = await context.server.app.inject({
      method: "GET",
      url: bookUrl(context, first.id),
      headers: { cookie: context.cookie },
    });
    expect(found.statusCode).toBe(200);
    expect((found.json() as Book).title).toBe("Premier");

    const missing = await context.server.app.inject({
      method: "GET",
      url: bookUrl(context, "id-999"),
      headers: { cookie: context.cookie },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: "Livre introuvable : id-999." });
  });

  it("accepte une couverture locale contrôlée et la retire", async () => {
    const context = await setup();
    const created = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Couverture locale", cover: "/api/covers/isbn/9782070368228" },
    });
    expect(created.statusCode).toBe(201);
    expect((created.json() as Book).cover).toBe("/api/covers/isbn/9782070368228");

    const removed = await context.server.app.inject({
      method: "PATCH",
      url: bookUrl(context, (created.json() as Book).id),
      headers: { cookie: context.cookie },
      payload: { cover: null },
    });
    expect(removed.statusCode).toBe(200);
    expect((removed.json() as Book).cover).toBeNull();

    const invalid = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Couverture invalide", cover: "/api/covers/isbn/pas-un-isbn" },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it("refuse les créations invalides et les bibliothèques inconnues", async () => {
    const context = await setup();
    const invalidPayloads: ReadonlyArray<Record<string, unknown>> = [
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
      const response = await context.server.app.inject({
        method: "POST",
        url: bookUrl(context),
        headers: { cookie: context.cookie },
        payload,
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error: expect.any(String) });
    }
    const unknownLibrary = await context.server.app.inject({
      method: "POST",
      url: "/api/libraries/inconnue/books",
      headers: { cookie: context.cookie },
      payload: { title: "Titre" },
    });
    expect(unknownLibrary.statusCode).toBe(404);
    expect(unknownLibrary.json()).toEqual({ error: "Bibliothèque introuvable : inconnue." });

    const empty = await context.server.app.inject({
      method: "GET",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
    });
    expect(empty.json()).toEqual([]);
  });

  it("refuse un identifiant de bibliothèque vide après nettoyage", async () => {
    const context = await setup();
    const response = await context.server.app.inject({
      method: "GET",
      url: "/api/libraries/%20%20/books",
      headers: { cookie: context.cookie },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: expect.stringContaining("libraryId") });

    const emptyBookId = await context.server.app.inject({
      method: "GET",
      url: `${bookUrl(context)}/%20%20`,
      headers: { cookie: context.cookie },
    });
    expect(emptyBookId.statusCode).toBe(400);
  });

  it("modifie un livre et applique les règles de dates", async () => {
    const context = await setup();
    const created = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Dune", author: "Frank Herbert", status: "reading", rating: 5, review: "Bien" },
    });
    const book = created.json() as Book;
    context.today.value = "2026-12-26";
    const updated = await context.server.app.inject({
      method: "PATCH",
      url: bookUrl(context, book.id),
      headers: { cookie: context.cookie },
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
    const context = await setup();
    const created = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Dune" },
    });
    const id = (created.json() as Book).id;

    const empty = await context.server.app.inject({
      method: "PATCH",
      url: bookUrl(context, id),
      headers: { cookie: context.cookie },
      payload: {},
    });
    expect(empty.statusCode).toBe(400);
    expect(empty.json()).toMatchObject({ error: expect.any(String) });

    const invalid = await context.server.app.inject({
      method: "PATCH",
      url: bookUrl(context, id),
      headers: { cookie: context.cookie },
      payload: { rating: 0 },
    });
    expect(invalid.statusCode).toBe(400);

    const unknownField = await context.server.app.inject({
      method: "PATCH",
      url: bookUrl(context, id),
      headers: { cookie: context.cookie },
      payload: { foo: "bar" },
    });
    expect(unknownField.statusCode).toBe(400);

    const missing = await context.server.app.inject({
      method: "PATCH",
      url: bookUrl(context, "id-999"),
      headers: { cookie: context.cookie },
      payload: { title: "Nouveau" },
    });
    expect(missing.statusCode).toBe(404);
  });

  it("supprime un livre", async () => {
    const context = await setup();
    const created = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Dune" },
    });
    const id = (created.json() as Book).id;

    const deleted = await context.server.app.inject({
      method: "DELETE",
      url: bookUrl(context, id),
      headers: { cookie: context.cookie },
    });
    expect(deleted.statusCode).toBe(204);
    const list = await context.server.app.inject({
      method: "GET",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
    });
    expect(list.json()).toEqual([]);
    const missing = await context.server.app.inject({
      method: "DELETE",
      url: bookUrl(context, id),
      headers: { cookie: context.cookie },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: `Livre introuvable : ${id}.` });
  });

  it("cloisonne les livres entre bibliothèques et entre utilisateurs", async () => {
    const context = await setup();
    const otherLibrary = await createLibraryForTest(context.server, context.cookie, "Autre bibliothèque");
    const created = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Livre privé" },
    });
    const book = created.json() as Book;

    const ownOtherLibrary = await context.server.app.inject({
      method: "GET",
      url: `/api/libraries/${otherLibrary.id}/books/${book.id}`,
      headers: { cookie: context.cookie },
    });
    expect(ownOtherLibrary.statusCode).toBe(404);
    expect(ownOtherLibrary.json()).toEqual({ error: `Livre introuvable : ${book.id}.` });

    const beatrice = await registerAccount(context.server, {
      displayName: "Béatrice",
      email: "beatrice@exemple.fr",
      password: "autre-mot-de-passe",
    });
    for (const [method, url, payload] of [
      ["GET", `/api/libraries/${context.libraryId}/books`, undefined],
      ["GET", bookUrl(context, book.id), undefined],
      ["POST", `/api/libraries/${context.libraryId}/books`, { title: "Intrusion" }],
      ["PATCH", bookUrl(context, book.id), { title: "Volé" }],
      ["DELETE", bookUrl(context, book.id), undefined],
    ] as const) {
      const response = await context.server.app.inject({
        method,
        url,
        headers: { cookie: beatrice.cookie },
        ...(payload ? { payload } : {}),
      });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: `Bibliothèque introuvable : ${context.libraryId}.` });
    }
    const stillThere = await context.server.app.inject({
      method: "GET",
      url: bookUrl(context, book.id),
      headers: { cookie: context.cookie },
    });
    expect(stillThere.statusCode).toBe(200);
    expect((stillThere.json() as Book).title).toBe("Livre privé");

    const noSession = await context.server.app.inject({
      method: "GET",
      url: bookUrl(context),
    });
    expect(noSession.statusCode).toBe(401);
  });

  it("accepte une couverture téléversée de la même bibliothèque et refuse les autres", async () => {
    const context = await setup();
    const cover = await uploadCover(context, context.libraryId);
    expect(cover).toMatch(/^\/api\/covers\/uploads\//);

    const created = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Dune", cover },
    });
    expect(created.statusCode).toBe(201);
    const book = created.json() as Book;
    expect(book.cover).toBe(cover);

    const otherLibrary = await createLibraryForTest(
      context.server,
      context.cookie,
      "Autre bibliothèque",
    );
    const foreignCover = await uploadCover(context, otherLibrary.id);

    const foreignCreate = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Titre", cover: foreignCover },
    });
    expect(foreignCreate.statusCode).toBe(400);
    expect(foreignCreate.json()).toEqual({
      error: "Couverture introuvable dans cette bibliothèque.",
    });

    const unknownCreate = await context.server.app.inject({
      method: "POST",
      url: bookUrl(context),
      headers: { cookie: context.cookie },
      payload: { title: "Titre", cover: "/api/covers/uploads/inconnue" },
    });
    expect(unknownCreate.statusCode).toBe(400);

    const foreignPatch = await context.server.app.inject({
      method: "PATCH",
      url: bookUrl(context, book.id),
      headers: { cookie: context.cookie },
      payload: { cover: foreignCover },
    });
    expect(foreignPatch.statusCode).toBe(400);

    const removed = await context.server.app.inject({
      method: "PATCH",
      url: bookUrl(context, book.id),
      headers: { cookie: context.cookie },
      payload: { cover: null },
    });
    expect(removed.statusCode).toBe(200);
    expect((removed.json() as Book).cover).toBeNull();
  });
});
