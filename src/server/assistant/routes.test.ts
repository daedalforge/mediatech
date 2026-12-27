import { afterEach, describe, expect, it } from "vitest";
import type { Book, Location } from "../../domain/types.js";
import type { AssistantResponse } from "../../shared/api.js";
import {
  createLibraryForTest,
  createTestServer,
  registerAccount,
  type TestServer,
} from "../../test/server.js";
import type {
  AssistantGeneration,
  AssistantGenerationInput,
  AssistantGenerator,
} from "./provider.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

interface SeedContext {
  readonly server: TestServer;
  readonly cookie: string;
  readonly userId: string;
  readonly email: string;
  readonly libraryId: string;
  readonly secondLibraryId: string;
  readonly dune: Book;
  readonly peste: Book;
  readonly dahlia: Book;
  readonly etranger: Book;
  readonly sisyphe: Book;
}

async function listLibraries(serverInstance: TestServer, cookie: string) {
  const response = await serverInstance.app.inject({
    method: "GET",
    url: "/api/libraries",
    headers: { cookie },
  });
  expect(response.statusCode).toBe(200);
  return response.json() as Array<{ id: string; name: string }>;
}

async function createBook(
  serverInstance: TestServer,
  cookie: string,
  libraryId: string,
  payload: Record<string, unknown>,
): Promise<Book> {
  const response = await serverInstance.app.inject({
    method: "POST",
    url: `/api/libraries/${libraryId}/books`,
    headers: { cookie },
    payload,
  });
  expect(response.statusCode).toBe(201);
  return response.json() as Book;
}

async function createLocation(
  serverInstance: TestServer,
  cookie: string,
  libraryId: string,
  payload: Record<string, unknown>,
): Promise<Location> {
  const response = await serverInstance.app.inject({
    method: "POST",
    url: `/api/libraries/${libraryId}/locations`,
    headers: { cookie },
    payload,
  });
  expect(response.statusCode).toBe(201);
  return response.json() as Location;
}

async function createLoan(
  serverInstance: TestServer,
  cookie: string,
  libraryId: string,
  bookId: string,
): Promise<void> {
  const response = await serverInstance.app.inject({
    method: "POST",
    url: `/api/libraries/${libraryId}/books/${bookId}/loans`,
    headers: { cookie },
    payload: { direction: "lent", counterparty: "Camille", dueOn: "2027-01-10" },
  });
  expect(response.statusCode).toBe(201);
}

async function ask(
  serverInstance: TestServer,
  cookie: string,
  question: string,
): Promise<AssistantResponse> {
  const response = await serverInstance.app.inject({
    method: "POST",
    url: "/api/assistant",
    headers: { cookie },
    payload: { question },
  });
  expect(response.statusCode).toBe(200);
  return response.json() as AssistantResponse;
}

async function seed(generator: AssistantGenerator | null = null): Promise<SeedContext> {
  server = createTestServer({ assistantGenerator: generator });
  const account = await registerAccount(server, {
    displayName: "Albert Camus",
    email: "albert-assistant@exemple.test",
  });
  const libraries = await listLibraries(server, account.cookie);
  const libraryId = libraries[0]?.id;
  if (!libraryId) throw new Error("Bibliothèque par défaut absente.");
  const second = await createLibraryForTest(server, account.cookie, "Romans");

  const building = await createLocation(server, account.cookie, libraryId, { name: "Maison" });
  const room = await createLocation(server, account.cookie, libraryId, {
    name: "Chambre",
    parentId: building.id,
  });
  const shelf = await createLocation(server, account.cookie, libraryId, {
    name: "Étagère A",
    parentId: room.id,
  });
  const dune = await createBook(server, account.cookie, libraryId, {
    title: "Dune",
    author: "Frank Herbert",
    status: "to-read",
    tags: ["roman", "science-fiction"],
    description: "Sur Arrakis, une planète désertique.",
    locationId: shelf.id,
    review: "Mon avis confidentiel ne doit pas partir.",
  });
  await createLoan(server, account.cookie, libraryId, dune.id);
  const peste = await createBook(server, account.cookie, libraryId, {
    title: "La Peste",
    author: "Albert Camus",
    status: "read",
    rating: 4,
    tags: ["roman", "classique"],
  });
  const dahlia = await createBook(server, account.cookie, libraryId, {
    title: "Le Dahlia noir",
    author: "James Ellroy",
    status: "to-read",
    tags: ["roman", "polar"],
    review: "Avis privé du Dahlia.",
  });
  const etranger = await createBook(server, account.cookie, second.id, {
    title: "L’Étranger",
    author: "Albert Camus",
    status: "to-read",
    tags: ["roman", "classique", "court"],
  });
  const sisyphe = await createBook(server, account.cookie, second.id, {
    title: "Le Mythe de Sisyphe",
    author: "Albert Camus",
    status: "read",
    rating: 3,
    tags: ["essai", "philosophie", "court"],
  });

  return {
    server,
    cookie: account.cookie,
    userId: account.user.id,
    email: account.user.email,
    libraryId,
    secondLibraryId: second.id,
    dune,
    peste,
    dahlia,
    etranger,
    sisyphe,
  };
}

function recordingGenerator(
  handler: (input: AssistantGenerationInput) => AssistantGeneration,
): { readonly generator: AssistantGenerator; readonly calls: AssistantGenerationInput[] } {
  const calls: AssistantGenerationInput[] = [];
  return {
    calls,
    generator: {
      async generate(input) {
        calls.push(input);
        return handler(input);
      },
    },
  };
}

describe("API /api/assistant — accès et validation", () => {
  it("exige une session et valide le corps", async () => {
    await seed();
    const context = server;
    if (!context) throw new Error("Serveur absent.");
    const anonymous = await context.app.inject({
      method: "POST",
      url: "/api/assistant",
      payload: { question: "Bonjour" },
    });
    expect(anonymous.statusCode).toBe(401);
    const account = await registerAccount(context, { email: "validation@exemple.test" });
    for (const payload of [
      { question: "   " },
      { question: "x".repeat(501) },
      { question: "Bonjour", extra: true },
      {},
    ]) {
      const response = await context.app.inject({
        method: "POST",
        url: "/api/assistant",
        headers: { cookie: account.cookie },
        payload,
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toHaveProperty("error");
    }
  });
});

describe("API /api/assistant — recherche locale", () => {
  it("cherche dans toutes les bibliothèques accessibles et renvoie les livres réels", async () => {
    const context = await seed();
    const response = await ask(context.server, context.cookie, "Qu’est-ce que j’ai déjà lu de Camus ?");
    expect(response.generatedBy).toBe("local");
    expect(response.scope).toEqual({ libraryCount: 2, bookCount: 5 });
    expect(response.books.map((book) => book.title)).toEqual(["La Peste", "Le Mythe de Sisyphe"]);
    expect(response.books.map((book) => book.libraryName)).toEqual(["Mon carnet", "Romans"]);
    expect(response.answer).toContain("Vous avez déjà lu 2 livres d’Albert Camus");
    expect(response.answer).not.toContain("Dune");
  });

  it("donne l’emplacement et le prêt d’un titre", async () => {
    const context = await seed();
    const response = await ask(context.server, context.cookie, "Où est rangé Dune ?");
    expect(response.generatedBy).toBe("local");
    expect(response.books).toHaveLength(1);
    expect(response.books[0]).toMatchObject({
      id: context.dune.id,
      libraryName: "Mon carnet",
      status: "to-read",
      locationLabel: "Maison › Chambre › Étagère A",
      loan: { direction: "lent", counterparty: "Camille", dueOn: "2027-01-10", state: "active" },
    });
    expect(response.answer).toContain("Maison › Chambre › Étagère A");
    expect(response.answer).toContain("prêté à Camille");
    expect(response.answer).not.toContain("Mon avis confidentiel");
  });

  it("filtre par genre, par prêt et par longueur", async () => {
    const context = await seed();
    const polar = await ask(context.server, context.cookie, "Un polar");
    expect(polar.books.map((book) => book.title)).toEqual(["Le Dahlia noir"]);
    const lent = await ask(context.server, context.cookie, "Quels livres sont prêtés ?");
    expect(lent.books.map((book) => book.title)).toEqual(["Dune"]);
    expect(lent.books[0]?.loan?.counterparty).toBe("Camille");
    const courts = await ask(context.server, context.cookie, "Un livre court");
    expect(courts.books.length).toBeGreaterThan(0);
    expect(courts.answer).toContain("nombre de pages");
  });

  it("ne lit pas les livres d’un autre compte", async () => {
    const context = await seed();
    const other = await registerAccount(context.server, {
      displayName: "Boris",
      email: "boris-assistant@exemple.test",
    });
    const otherLibraries = await listLibraries(context.server, other.cookie);
    const otherLibraryId = otherLibraries[0]?.id;
    if (!otherLibraryId) throw new Error("Bibliothèque du second compte absente.");
    await createBook(context.server, other.cookie, otherLibraryId, {
      title: "Le Secret",
      author: "Boris",
      description: "Un livre secret que personne d’autre ne doit voir.",
    });
    const response = await ask(context.server, context.cookie, "Un livre secret");
    expect(response.scope.bookCount).toBe(5);
    expect(response.books).toEqual([]);
    expect(response.answer).not.toContain("Le Secret");
  });

  it("inclut une bibliothèque partagée avec le suivi personnel du compte connecté", async () => {
    const context = await seed();
    const owner = await registerAccount(context.server, {
      displayName: "Camille",
      email: "camille-assistant@exemple.test",
    });
    const ownerLibraries = await listLibraries(context.server, owner.cookie);
    const ownerLibraryId = ownerLibraries[0]?.id;
    if (!ownerLibraryId) throw new Error("Bibliothèque de Camille absente.");
    const sharedBook = await createBook(context.server, owner.cookie, ownerLibraryId, {
      title: "Le Nom de la rose",
      author: "Umberto Eco",
      status: "read",
      rating: 5,
      review: "Avis de Camille.",
    });
    const invitation = await context.server.app.inject({
      method: "POST",
      url: `/api/libraries/${ownerLibraryId}/invitations`,
      headers: { cookie: owner.cookie },
      payload: { email: context.email },
    });
    expect(invitation.statusCode).toBe(201);
    const invitationId = (invitation.json() as { id: string }).id;
    const accepted = await context.server.app.inject({
      method: "POST",
      url: `/api/invitations/${invitationId}/accept`,
      headers: { cookie: context.cookie },
    });
    expect(accepted.statusCode).toBe(204);

    const response = await ask(context.server, context.cookie, "Où est rangé Le Nom de la rose ?");
    expect(response.scope.libraryCount).toBe(3);
    const found = response.books.find((book) => book.id === sharedBook.id);
    expect(found).toMatchObject({
      status: "to-read",
      loan: null,
    });
    expect(response.answer).not.toContain("Avis de Camille");

    const read = await ask(context.server, context.cookie, "Quels livres ai-je déjà lus ?");
    expect(read.books.some((book) => book.id === sharedBook.id)).toBe(false);
  });
});

describe("API /api/assistant — fournisseur IA", () => {
  it("envoie les candidats au fournisseur et utilise sa réponse", async () => {
    const recorder = recordingGenerator((input) => {
      const first = input.books[0];
      return {
        answer: "Je vous propose Le Dahlia noir.",
        books: first ? [{ id: first.id, reason: "Un polar dans vos livres." }] : [],
      };
    });
    const context = await seed(recorder.generator);
    const response = await ask(context.server, context.cookie, "Un polar");
    expect(response.generatedBy).toBe("model");
    expect(response.answer).toBe("Je vous propose Le Dahlia noir.");
    expect(response.books).toHaveLength(1);
    expect(response.books[0]?.reason).toBe("Un polar dans vos livres.");
    expect(recorder.calls).toHaveLength(1);
    expect(recorder.calls[0]?.question).toBe("Un polar");
    expect(recorder.calls[0]?.books.map((book) => book.title)).toEqual(["Le Dahlia noir"]);
    expect(recorder.calls[0]?.scope).toEqual({ libraryCount: 2, bookCount: 5 });
    expect(JSON.stringify(recorder.calls[0])).not.toContain("Avis privé du Dahlia.");
  });

  it("envoie tous les livres quand la recherche ne trouve rien dans une petite bibliothèque", async () => {
    const recorder = recordingGenerator(() => ({ answer: "Je ne trouve rien.", books: [] }));
    const context = await seed(recorder.generator);
    const response = await ask(context.server, context.cookie, "Parle-moi de mes livres");
    expect(response.generatedBy).toBe("model");
    expect(response.books).toEqual([]);
    expect(response.answer).toBe("Je ne trouve rien.");
    expect(recorder.calls[0]?.near).toBe(true);
    expect(recorder.calls[0]?.books).toHaveLength(5);
  });

  it("retombe sur la réponse locale si le fournisseur échoue", async () => {
    const failingContext = await seed({
      async generate() {
        throw new Error("Panne du fournisseur.");
      },
    });
    const failed = await ask(failingContext.server, failingContext.cookie, "Un polar");
    expect(failed.generatedBy).toBe("local");
    expect(failed.answer).toContain("Le Dahlia noir");
  });

  it("retombe sur la réponse locale si le fournisseur invente un identifiant", async () => {
    const unknown = recordingGenerator(() => ({
      answer: "Un livre inventé.",
      books: [{ id: "livre-inconnu", reason: "Inventé." }],
    }));
    const context = await seed(unknown.generator);
    const fallback = await ask(context.server, context.cookie, "Un polar");
    expect(fallback.generatedBy).toBe("local");
    expect(fallback.books.map((book) => book.title)).toEqual(["Le Dahlia noir"]);
  });
});
