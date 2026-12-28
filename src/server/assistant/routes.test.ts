import { afterEach, describe, expect, it, vi } from "vitest";
import { ASSISTANT_QUESTION_MAX_LENGTH } from "../../domain/assistant.js";
import { BOOK_DESCRIPTION_MAX_LENGTH } from "../../domain/types.js";
import type { Book, Location } from "../../domain/types.js";
import { ASSISTANT_AUDIO_MAX_BYTES, ASSISTANT_IMAGE_MAX_BYTES } from "../../shared/assistant.js";
import type { AssistantResponse, BookMetadata } from "../../shared/api.js";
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
import type { MetadataProvider } from "../metadata/provider.js";
import type { AssistantTranscriber } from "./transcription.js";
import type { AssistantVisionReader } from "./vision.js";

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

async function seed(
  generator: AssistantGenerator | null = null,
  metadata?: MetadataProvider,
  transcription: AssistantTranscriber | null = null,
  vision: AssistantVisionReader | null = null,
): Promise<SeedContext> {
  await server?.close();
  server = null;
  server = createTestServer({
    assistantGenerator: generator,
    assistantTranscription: transcription,
    assistantVision: vision,
    ...(metadata ? { metadata } : {}),
  });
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
    isbn: "9780441172719",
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

function planningGenerator(
  handler: (input: AssistantGenerationInput) => AssistantGeneration,
  proposedQueries: readonly string[],
): {
  readonly generator: AssistantGenerator;
  readonly calls: AssistantGenerationInput[];
  readonly questions: string[];
} {
  const calls: AssistantGenerationInput[] = [];
  const questions: string[] = [];
  return {
    calls,
    questions,
    generator: {
      async generate(input) {
        calls.push(input);
        return handler(input);
      },
      async proposeExternalQueries(question) {
        questions.push(question);
        return [...proposedQueries];
      },
    },
  };
}

function externalMetadata(
  handler: (query: string) => readonly BookMetadata[] | Promise<readonly BookMetadata[]>,
): { readonly provider: MetadataProvider; readonly queries: string[] } {
  const queries: string[] = [];
  return {
    queries,
    provider: {
      async search(query) {
        queries.push(query);
        return [...(await handler(query))];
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

describe("API /api/assistant — livres hors bibliothèque", () => {
  const fourmis: BookMetadata = {
    title: "Les Fourmis",
    author: "Bernard Werber",
    isbn: "9782253067377",
    description: "Un roman où les fourmis ont une civilisation.",
    tags: ["roman", "science-fiction"],
    cover: null,
    source: "Open Library",
  };
  const chute: BookMetadata = {
    title: "La Chute",
    author: "Albert Camus",
    isbn: "9782070360024",
    description: "Un monologue à Amsterdam.",
    tags: ["roman", "classique"],
    cover: null,
    source: "Open Library",
  };

  it("cherche un livre absent et renvoie sa notice avec sa source", async () => {
    const metadata = externalMetadata(() => [fourmis]);
    const context = await seed(null, metadata.provider);
    const response = await ask(context.server, context.cookie, "Tu connais Les Fourmis ?");
    expect(response.generatedBy).toBe("local");
    expect(response.books).toEqual([]);
    expect(response.externalBooks).toEqual([
      {
        id: "external-1",
        title: "Les Fourmis",
        author: "Bernard Werber",
        isbn: "9782253067377",
        description: "Un roman où les fourmis ont une civilisation.",
        tags: ["roman", "science-fiction"],
        cover: null,
        source: "Open Library",
        reason: "Hors bibliothèque",
      },
    ]);
    expect(response.answer).toContain("Je ne trouve pas ce livre dans vos bibliothèques");
    expect(response.answer).toContain("Les catalogues externes citent");
    expect(response.answer).toContain("source : Open Library");
    expect(metadata.queries).toEqual(["fourmis"]);
  });

  it("retire des résultats externes les livres déjà possédés", async () => {
    const metadata = externalMetadata(() => [
      {
        title: "Dune",
        author: "Frank Herbert",
        isbn: null,
        description: null,
        tags: [],
        cover: null,
        source: "Open Library",
      },
      fourmis,
    ]);
    const context = await seed(null, metadata.provider);
    const response = await ask(context.server, context.cookie, "Tu connais Les Fourmis ?");
    expect(response.externalBooks.map((book) => book.title)).toEqual(["Les Fourmis"]);
  });

  it("écarte aussi un résultat externe qui reprend l’ISBN d’un livre possédé", async () => {
    const metadata = externalMetadata(() => [
      {
        title: "Dune (édition anglaise)",
        author: "Frank Herbert",
        isbn: "978-0-441-17271-9",
        description: null,
        tags: [],
        cover: null,
        source: "Open Library",
      },
      fourmis,
    ]);
    const context = await seed(null, metadata.provider);
    const response = await ask(context.server, context.cookie, "Tu connais Les Fourmis ?");
    expect(response.externalBooks.map((book) => book.title)).toEqual(["Les Fourmis"]);
  });

  it("limite les notices externes aux trois plus pertinentes", async () => {
    const metadata = externalMetadata(() =>
      ["Un", "Deux", "Trois", "Quatre"].map((suffix) => ({
        title: `Livre ${suffix}`,
        author: `Auteur ${suffix}`,
        isbn: null,
        description: null,
        tags: [],
        cover: null,
        source: "Open Library",
      })),
    );
    const context = await seed(null, metadata.provider);
    const response = await ask(context.server, context.cookie, "Tu connais Les Fourmis ?");
    expect(response.externalBooks).toHaveLength(3);
    expect(response.externalBooks.map((book) => book.title)).toEqual([
      "Livre Un",
      "Livre Deux",
      "Livre Trois",
    ]);
  });

  it("cherche l’extérieur quand la demande est explicite, même avec des résultats locaux", async () => {
    const metadata = externalMetadata(() => [chute]);
    const context = await seed(null, metadata.provider);
    const response = await ask(
      context.server,
      context.cookie,
      "Quels livres de Camus je n’ai pas ?",
    );
    expect(response.books.length).toBe(3);
    expect(response.externalBooks.map((book) => book.title)).toEqual(["La Chute"]);
    expect(response.answer).toContain("Vous avez 3 livres d’Albert Camus");
    expect(response.answer).toContain("Hors bibliothèque, les catalogues externes citent");
    expect(response.answer).toContain("La Chute");
    expect(metadata.queries).toEqual(["Albert Camus"]);
  });

  it("ne sollicite pas les catalogues pour une recherche locale satisfaite", async () => {
    const metadata = externalMetadata(() => {
      throw new Error("Les catalogues ne devaient pas être interrogés.");
    });
    const context = await seed(null, metadata.provider);
    const response = await ask(context.server, context.cookie, "Un polar");
    expect(response.books.map((book) => book.title)).toEqual(["Le Dahlia noir"]);
    expect(response.externalBooks).toEqual([]);
    expect(metadata.queries).toEqual([]);
  });

  it("signale une recherche externe vide", async () => {
    const metadata = externalMetadata(() => []);
    const context = await seed(null, metadata.provider);
    const response = await ask(context.server, context.cookie, "Tu connais Les Fourmis ?");
    expect(response.externalBooks).toEqual([]);
    expect(response.answer).toContain(
      "dans vos bibliothèques ni dans les catalogues externes",
    );
  });

  it("signale des catalogues indisponibles sans casser la réponse locale", async () => {
    const metadata = externalMetadata(() => {
      throw new Error("Catalogue en panne.");
    });
    const context = await seed(null, metadata.provider);
    const external = await ask(context.server, context.cookie, "Tu connais Les Fourmis ?");
    expect(external.books).toEqual([]);
    expect(external.externalBooks).toEqual([]);
    expect(external.answer).toContain("momentanément indisponible");

    const local = await ask(
      context.server,
      context.cookie,
      "Quels livres de Camus je n’ai pas ?",
    );
    expect(local.books.length).toBe(3);
    expect(local.answer).toContain("Vous avez 3 livres d’Albert Camus");
    expect(local.answer).toContain("momentanément indisponible");
  });
});

describe("API /api/assistant — fournisseur IA", () => {
  it("envoie les candidats au fournisseur et utilise sa réponse", async () => {
    const recorder = recordingGenerator((input) => {
      const first = input.books[0];
      return {
        answer: "Je vous propose Le Dahlia noir.",
        books: first ? [{ id: first.id, reason: "Un polar dans vos livres." }] : [],
        externalBooks: [],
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
    const recorder = recordingGenerator(() => ({
      answer: "Je ne trouve rien.",
      books: [],
      externalBooks: [],
    }));
    const context = await seed(recorder.generator);
    const response = await ask(context.server, context.cookie, "Parle-moi de mes livres");
    expect(response.generatedBy).toBe("model");
    expect(response.books).toEqual([]);
    expect(response.answer).toBe("Je ne trouve rien.");
    expect(recorder.calls[0]?.near).toBe(true);
    expect(recorder.calls[0]?.books).toHaveLength(5);
  });

  it("transmet les notices externes au fournisseur et utilise ses choix", async () => {
    const metadata = externalMetadata(() => [
      {
        title: "Les Fourmis",
        author: "Bernard Werber",
        isbn: "9782253067377",
        description: "Un roman où les fourmis ont une civilisation.",
        tags: ["roman", "science-fiction"],
        cover: null,
        source: "Open Library",
      },
    ]);
    const recorder = recordingGenerator((input) => {
      const external = input.externalBooks[0];
      return {
        answer: "Les Fourmis est une notice externe.",
        books: [],
        externalBooks: external
          ? [{ id: external.id, reason: "Le titre correspond." }]
          : [],
      };
    });
    const context = await seed(recorder.generator, metadata.provider);
    const response = await ask(context.server, context.cookie, "Tu connais Les Fourmis ?");
    expect(response.generatedBy).toBe("model");
    expect(response.books).toEqual([]);
    expect(response.externalBooks).toMatchObject([
      {
        title: "Les Fourmis",
        source: "Open Library",
        reason: "Le titre correspond.",
      },
    ]);
    expect(recorder.calls[0]?.externalStatus).toBe("found");
    expect(recorder.calls[0]?.books).toEqual([]);
    expect(recorder.calls[0]?.externalBooks.map((book) => book.title)).toEqual(["Les Fourmis"]);
  });

  it("retombe en local si le fournisseur invente un identifiant externe", async () => {
    const metadata = externalMetadata(() => [
      {
        title: "Les Fourmis",
        author: "Bernard Werber",
        isbn: "9782253067377",
        description: "Un roman où les fourmis ont une civilisation.",
        tags: ["roman"],
        cover: null,
        source: "Open Library",
      },
    ]);
    const invalid = recordingGenerator(() => ({
      answer: "Notice inventée.",
      books: [],
      externalBooks: [{ id: "external-inconnu", reason: "Inventé." }],
    }));
    const context = await seed(invalid.generator, metadata.provider);
    const response = await ask(context.server, context.cookie, "Tu connais Les Fourmis ?");
    expect(response.generatedBy).toBe("local");
    expect(response.externalBooks.map((book) => book.title)).toEqual(["Les Fourmis"]);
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
      externalBooks: [],
    }));
    const context = await seed(unknown.generator);
    const fallback = await ask(context.server, context.cookie, "Un polar");
    expect(fallback.generatedBy).toBe("local");
    expect(fallback.books.map((book) => book.title)).toEqual(["Le Dahlia noir"]);
  });
});

describe("API /api/assistant/transcription", () => {
  it("indique si la transcription serveur est configurée", async () => {
    const withoutTranscription = await seed();
    const unavailable = await withoutTranscription.server.app.inject({
      method: "GET",
      url: "/api/assistant/transcription",
      headers: { cookie: withoutTranscription.cookie },
    });
    expect(unavailable.statusCode).toBe(200);
    expect(unavailable.json()).toEqual({ available: false });

    const withTranscription = await seed(null, undefined, {
      transcribe: vi.fn(async () => "Un polar"),
    });
    const available = await withTranscription.server.app.inject({
      method: "GET",
      url: "/api/assistant/transcription",
      headers: { cookie: withTranscription.cookie },
    });
    expect(available.statusCode).toBe(200);
    expect(available.json()).toEqual({ available: true });
  });

  it("transcrit un enregistrement authentifié sans le stocker", async () => {
    const transcribe = vi.fn(async () => "  Un polar  ");
    const context = await seed(null, undefined, { transcribe });
    const response = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/transcription",
      headers: { cookie: context.cookie, "content-type": "audio/mp4" },
      payload: Buffer.from([1, 2, 3]),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ text: "Un polar" });
    expect(transcribe).toHaveBeenCalledWith(expect.any(Uint8Array), "audio/mp4");
  });

  it("tronque la transcription à la longueur maximale d'une question", async () => {
    const context = await seed(null, undefined, {
      transcribe: vi.fn(async () => "x".repeat(2_500)),
    });
    const response = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/transcription",
      headers: { cookie: context.cookie, "content-type": "audio/webm" },
      payload: Buffer.from([1]),
    });

    expect(response.statusCode).toBe(200);
    expect((response.json() as { text: string }).text).toHaveLength(
      ASSISTANT_QUESTION_MAX_LENGTH,
    );
  });

  it("refuse un service non configuré, un format, un corps vide ou trop grand", async () => {
    const withoutTranscription = await seed();
    const unavailable = await withoutTranscription.server.app.inject({
      method: "POST",
      url: "/api/assistant/transcription",
      headers: { cookie: withoutTranscription.cookie, "content-type": "audio/mp4" },
      payload: Buffer.from([1]),
    });
    expect(unavailable.statusCode).toBe(503);

    const context = await seed(null, undefined, {
      transcribe: vi.fn(async () => "Un polar"),
    });
    const unsupported = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/transcription",
      headers: { cookie: context.cookie, "content-type": "text/plain" },
      payload: "bonjour",
    });
    expect(unsupported.statusCode).toBe(415);

    const empty = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/transcription",
      headers: { cookie: context.cookie, "content-type": "audio/mp4" },
    });
    expect(empty.statusCode).toBe(400);

    const tooLarge = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/transcription",
      headers: { cookie: context.cookie, "content-type": "audio/mp4" },
      payload: Buffer.alloc(ASSISTANT_AUDIO_MAX_BYTES + 1),
    });
    expect(tooLarge.statusCode).toBe(413);
  });

  it("exige une session et signale une panne du fournisseur", async () => {
    const unauthenticated = await seed(null, undefined, {
      transcribe: vi.fn(async () => "Un polar"),
    });
    const denied = await unauthenticated.server.app.inject({
      method: "GET",
      url: "/api/assistant/transcription",
    });
    expect(denied.statusCode).toBe(401);

    const failing = await seed(null, undefined, {
      transcribe: vi.fn(async () => {
        throw new Error("Panne fournisseur.");
      }),
    });
    const response = await failing.server.app.inject({
      method: "POST",
      url: "/api/assistant/transcription",
      headers: { cookie: failing.cookie, "content-type": "audio/ogg" },
      payload: Buffer.from([1]),
    });
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({
      error: "La transcription audio a échoué. Réessayez ou écrivez votre question.",
    });
  });
});

describe("API /api/assistant/vision", () => {
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  it("indique si la lecture de photo est configurée", async () => {
    const withoutVision = await seed();
    const unavailable = await withoutVision.server.app.inject({
      method: "GET",
      url: "/api/assistant/vision",
      headers: { cookie: withoutVision.cookie },
    });
    expect(unavailable.statusCode).toBe(200);
    expect(unavailable.json()).toEqual({ available: false });

    const withVision = await seed(null, undefined, null, {
      readDescription: vi.fn(async () => "Un roman."),
    });
    const available = await withVision.server.app.inject({
      method: "GET",
      url: "/api/assistant/vision",
      headers: { cookie: withVision.cookie },
    });
    expect(available.statusCode).toBe(200);
    expect(available.json()).toEqual({ available: true });
  });

  it("lit une photo authentifiée sans la stocker", async () => {
    const readDescription = vi.fn(async () => "  La description du livre.  ");
    const context = await seed(null, undefined, null, { readDescription });
    const response = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/vision",
      headers: { cookie: context.cookie, "content-type": "image/jpeg" },
      payload: JPEG,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ text: "La description du livre." });
    expect(readDescription).toHaveBeenCalledWith(expect.any(Uint8Array), "image/jpeg");
  });

  it("tronque le texte à la longueur maximale d'une description", async () => {
    const context = await seed(null, undefined, null, {
      readDescription: vi.fn(async () => "x".repeat(BOOK_DESCRIPTION_MAX_LENGTH + 100)),
    });
    const response = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/vision",
      headers: { cookie: context.cookie, "content-type": "image/jpeg" },
      payload: JPEG,
    });

    expect(response.statusCode).toBe(200);
    expect((response.json() as { text: string }).text).toHaveLength(BOOK_DESCRIPTION_MAX_LENGTH);
  });

  it("refuse un service non configuré, un format, un corps vide ou trop grand", async () => {
    const withoutVision = await seed();
    const unavailable = await withoutVision.server.app.inject({
      method: "POST",
      url: "/api/assistant/vision",
      headers: { cookie: withoutVision.cookie, "content-type": "image/jpeg" },
      payload: JPEG,
    });
    expect(unavailable.statusCode).toBe(503);

    const context = await seed(null, undefined, null, {
      readDescription: vi.fn(async () => "Un roman."),
    });
    const unsupported = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/vision",
      headers: { cookie: context.cookie, "content-type": "text/plain" },
      payload: "bonjour",
    });
    expect(unsupported.statusCode).toBe(415);

    const invalidImage = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/vision",
      headers: { cookie: context.cookie, "content-type": "image/jpeg" },
      payload: Buffer.from("pas une image"),
    });
    expect(invalidImage.statusCode).toBe(415);

    const empty = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/vision",
      headers: { cookie: context.cookie, "content-type": "image/jpeg" },
    });
    expect(empty.statusCode).toBe(400);

    const tooLarge = await context.server.app.inject({
      method: "POST",
      url: "/api/assistant/vision",
      headers: { cookie: context.cookie, "content-type": "image/jpeg" },
      payload: Buffer.concat([JPEG, Buffer.alloc(ASSISTANT_IMAGE_MAX_BYTES + 1 - JPEG.length)]),
    });
    expect(tooLarge.statusCode).toBe(413);
  });

  it("exige une session et signale une panne du fournisseur", async () => {
    const unauthenticated = await seed(null, undefined, null, {
      readDescription: vi.fn(async () => "Un roman."),
    });
    const denied = await unauthenticated.server.app.inject({
      method: "GET",
      url: "/api/assistant/vision",
    });
    expect(denied.statusCode).toBe(401);

    const failing = await seed(null, undefined, null, {
      readDescription: vi.fn(async () => {
        throw new Error("Panne fournisseur.");
      }),
    });
    const response = await failing.server.app.inject({
      method: "POST",
      url: "/api/assistant/vision",
      headers: { cookie: failing.cookie, "content-type": "image/jpeg" },
      payload: JPEG,
    });
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({
      error: "La lecture de la photo a échoué. Réessayez ou saisissez la description.",
    });
  });
});

describe("API /api/assistant — recherche par indice", () => {
  const dragonBall: BookMetadata = {
    title: "Dragon Ball",
    author: "Akira Toriyama",
    isbn: "9782723456789",
    description: "Les aventures de Son Goku et de Bulma.",
    tags: ["manga", "shonen"],
    cover: null,
    source: "BnF",
  };
  const question =
    "Tu connais un shonen avec un personnage qui s’appelle Bulma ?";

  it("analyse un indice, vérifie le titre proposé et le transmet à la réponse", async () => {
    const metadata = externalMetadata((query) =>
      query === "Dragon Ball" ? [dragonBall] : [],
    );
    const planner = planningGenerator(
      (input) => ({
        answer: "Bulma est un personnage de Dragon Ball.",
        books: [],
        externalBooks: input.externalBooks.map((book) => ({
          id: book.id,
          reason: "Le personnage Bulma.",
        })),
      }),
      ["Dragon Ball"],
    );
    const context = await seed(planner.generator, metadata.provider);

    const response = await ask(context.server, context.cookie, question);

    expect(planner.questions).toEqual([question]);
    expect(metadata.queries).toEqual(["shonen bulma", "Dragon Ball"]);
    expect(planner.calls).toHaveLength(1);
    expect(planner.calls[0]?.externalBooks.map((book) => book.title)).toEqual([
      "Dragon Ball",
    ]);
    expect(response.generatedBy).toBe("model");
    expect(response.externalBooks.map((book) => book.title)).toEqual(["Dragon Ball"]);
    expect(response.externalBooks[0]?.source).toBe("BnF");
    expect(response.answer).toContain("Bulma");
  });

  it("analyse malgré un résultat direct partiel et priorise le titre proposé vérifié", async () => {
    const spinOff: BookMetadata = {
      title: "Bulma, son goku et les Dragonballs",
      author: "Akira Toriyama",
      isbn: "9782723456796",
      description: "Un album dérivé de Dragon Ball.",
      tags: ["manga", "shonen"],
      cover: null,
      source: "BnF",
    };
    const metadata = externalMetadata((query) => {
      if (query === "Dragon Ball") return [dragonBall];
      if (query === "shonen bulma") return [spinOff];
      return [];
    });
    const planner = planningGenerator(
      (input) => ({
        answer: "C'est Dragon Ball, d'Akira Toriyama.",
        books: [],
        externalBooks: input.externalBooks.map((book) => ({
          id: book.id,
          reason: "Titre analysé.",
        })),
      }),
      ["Dragon Ball"],
    );
    const context = await seed(planner.generator, metadata.provider);

    const response = await ask(context.server, context.cookie, question);

    expect(planner.questions).toEqual([question]);
    expect(metadata.queries).toEqual(["shonen bulma", "Dragon Ball"]);
    expect(planner.calls[0]?.externalBooks.map((book) => book.title)).toEqual([
      "Dragon Ball",
      "Bulma, son goku et les Dragonballs",
    ]);
    expect(response.externalBooks.map((book) => book.title)).toEqual([
      "Dragon Ball",
      "Bulma, son goku et les Dragonballs",
    ]);
  });

  it("analyse un personnage même si des shonens locaux correspondent au genre", async () => {
    const metadata = externalMetadata((query) =>
      query === "Dragon Ball" ? [dragonBall] : [],
    );
    const planner = planningGenerator(
      (input) => ({
        answer: "Dragon Ball est le shonen qui met en scène Bulma.",
        books: [],
        externalBooks: input.externalBooks.map((book) => ({
          id: book.id,
          reason: "Personnage Bulma.",
        })),
      }),
      ["Dragon Ball"],
    );
    const context = await seed(planner.generator, metadata.provider);
    await createBook(context.server, context.cookie, context.libraryId, {
      title: "Naruto",
      author: "Masashi Kishimoto",
      tags: ["manga", "shonen"],
    });
    await createBook(context.server, context.cookie, context.libraryId, {
      title: "One Piece",
      author: "Eiichiro Oda",
      tags: ["manga", "shonen"],
    });
    const question =
      "trouve moi un shonen avec un personnage qui s’appelle bulma.";

    const response = await ask(context.server, context.cookie, question);

    expect(planner.questions).toEqual([question]);
    expect(metadata.queries).toEqual(["shonen bulma", "Dragon Ball"]);
    expect(planner.calls[0]?.books.map((book) => book.title)).toEqual(
      expect.arrayContaining(["Naruto", "One Piece"]),
    );
    expect(planner.calls[0]?.externalBooks.map((book) => book.title)).toEqual([
      "Dragon Ball",
    ]);
    expect(response.generatedBy).toBe("model");
    expect(response.externalBooks.map((book) => book.title)).toEqual(["Dragon Ball"]);
  });

  it("n'analyse pas les questions de résumé ou d'histoire d'un livre local", async () => {
    const metadata = externalMetadata(() => []);
    const planner = planningGenerator(
      () => ({
        answer: "La Peste est un roman d'Albert Camus.",
        books: [],
        externalBooks: [],
      }),
      ["Dragon Ball"],
    );
    const context = await seed(planner.generator, metadata.provider);

    await ask(context.server, context.cookie, "Quel est le résumé de La Peste ?");
    await ask(context.server, context.cookie, "Raconte-moi l’histoire de Dune");

    expect(planner.questions).toEqual([]);
    expect(metadata.queries).toEqual([]);
  });

  it("n'affiche pas un titre inventé qui n'existe dans aucun catalogue", async () => {
    const metadata = externalMetadata(() => []);
    const planner = planningGenerator(
      (input) => ({
        answer: "Je ne trouve pas ce livre.",
        books: [],
        externalBooks: input.externalBooks.map((book) => ({
          id: book.id,
          reason: "Titre inventé.",
        })),
      }),
      ["Naruto"],
    );
    const context = await seed(planner.generator, metadata.provider);

    const response = await ask(context.server, context.cookie, question);

    expect(metadata.queries).toEqual(["shonen bulma", "Naruto"]);
    expect(planner.calls[0]?.externalBooks).toEqual([]);
    expect(response.externalBooks).toEqual([]);
    expect(response.answer).toBe("Je ne trouve pas ce livre.");
  });

  it("ne relance pas d'analyse quand la recherche directe a trouvé un livre", async () => {
    const metadata = externalMetadata(() => [dragonBall]);
    const planner = planningGenerator(
      (input) => ({
        answer: "La recherche externe a trouvé Dragon Ball.",
        books: [],
        externalBooks: input.externalBooks.map((book) => ({
          id: book.id,
          reason: "Trouvé directement.",
        })),
      }),
      ["Autre titre"],
    );
    const context = await seed(planner.generator, metadata.provider);

    await ask(context.server, context.cookie, "Tu connais Dragon Ball ?");

    expect(planner.questions).toEqual([]);
    expect(metadata.queries).toEqual(["dragon ball"]);
  });

  it("ne relance pas d'analyse quand un livre local correspond", async () => {
    const metadata = externalMetadata(() => []);
    const planner = planningGenerator(
      () => ({
        answer: "Un roman.",
        books: [],
        externalBooks: [],
      }),
      ["Dragon Ball"],
    );
    const context = await seed(planner.generator, metadata.provider);

    await ask(context.server, context.cookie, "Un polar");

    expect(planner.questions).toEqual([]);
    expect(metadata.queries).toEqual([]);
  });

  it("ne relance pas d'analyse pour un ISBN ni pour une panne de catalogues", async () => {
    const isbnMetadata = externalMetadata(() => []);
    const isbnPlanner = planningGenerator(
      () => ({
        answer: "Aucun résultat.",
        books: [],
        externalBooks: [],
      }),
      ["Dragon Ball"],
    );
    const isbnContext = await seed(isbnPlanner.generator, isbnMetadata.provider);
    await ask(isbnContext.server, isbnContext.cookie, "ISBN 978-2-07-036822-8");
    expect(isbnPlanner.questions).toEqual([]);
    expect(isbnMetadata.queries).toEqual(["9782070368228"]);

    const unavailableMetadata = externalMetadata(() => {
      throw new Error("Panne des catalogues.");
    });
    const unavailablePlanner = planningGenerator(
      () => ({
        answer: "Les catalogues sont indisponibles.",
        books: [],
        externalBooks: [],
      }),
      ["Dragon Ball"],
    );
    const unavailableContext = await seed(
      unavailablePlanner.generator,
      unavailableMetadata.provider,
    );
    const response = await ask(unavailableContext.server, unavailableContext.cookie, question);
    expect(unavailablePlanner.questions).toEqual([]);
    expect(unavailableMetadata.queries).toEqual(["shonen bulma"]);
    expect(unavailablePlanner.calls[0]?.externalStatus).toBe("unavailable");
    expect(response.externalBooks).toEqual([]);
  });
});
