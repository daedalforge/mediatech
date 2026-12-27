import { describe, expect, it } from "vitest";
import type { AssistantBook } from "../../domain/assistant.js";
import {
  buildAssistantMessages,
  createOpenAiCompatibleAssistantGenerator,
  type AssistantGenerationInput,
} from "./provider.js";
import type { FetchLike } from "../metadata/provider.js";

const BOOK: AssistantBook = {
  id: "b1",
  libraryId: "l1",
  libraryName: "Mon carnet",
  title: "Dune",
  author: "Frank Herbert",
  isbn: "9782070368228",
  description: "Sur Arrakis. ".repeat(80),
  tags: ["roman", "science-fiction"],
  status: "to-read",
  rating: null,
  locationLabel: "Chambre › Étagère A",
  loan: {
    direction: "lent",
    counterparty: "Camille",
    dueOn: "2027-01-10",
    returnedOn: null,
    state: "active",
  },
};

const INPUT: AssistantGenerationInput = {
  question: "Où est rangé Dune ?",
  books: [BOOK],
  externalBooks: [],
  near: true,
  totalMatched: 3,
  scope: { libraryCount: 2, bookCount: 5 },
  externalStatus: "not-requested",
};

function responseJson(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function generatedContent(value: unknown): string {
  return JSON.stringify(value);
}

interface CapturedRequest {
  readonly url: string;
  readonly headers: Headers;
  readonly body: unknown;
}

function mockFetch(
  handler: (request: CapturedRequest) => Response,
): { readonly calls: CapturedRequest[]; readonly fetchMock: FetchLike } {
  const calls: CapturedRequest[] = [];
  const fetchMock: FetchLike = async (input, init) => {
    const request: CapturedRequest = {
      url: String(input),
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
    };
    calls.push(request);
    return handler(request);
  };
  return { calls, fetchMock };
}

describe("fournisseur IA compatible OpenAI", () => {
  it("envoie la question et les livres sans la clé dans le corps", async () => {
    const { calls, fetchMock } = mockFetch(() =>
      responseJson({
        choices: [
          {
            message: {
              content: generatedContent({
                answer: "Dune se trouve dans votre chambre.",
                books: [{ id: "b1", reason: "Le titre demandé." }],
              }),
            },
          },
        ],
      }),
    );
    const generator = createOpenAiCompatibleAssistantGenerator({
      apiKey: "cle-secrete",
      model: "modele-test",
      fetch: fetchMock,
    });
    const result = await generator.generate(INPUT);
    expect(result).toEqual({
      answer: "Dune se trouve dans votre chambre.",
      books: [{ id: "b1", reason: "Le titre demandé." }],
      externalBooks: [],
    });
    expect(calls[0]?.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer cle-secrete");
    expect(calls[0]?.headers.get("content-type")).toBe("application/json");
    expect(calls[0]?.headers.get("user-agent")).toContain("Mediatech");
    const body = calls[0]?.body as {
      model: string;
      temperature: number;
      response_format: { type: string };
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe("modele-test");
    expect(body.temperature).toBe(0.2);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[0]?.role).toBe("system");
    expect(body.messages[0]?.content).toContain("Tu réponds en français");
    expect(body.messages[0]?.content).toContain("JSON");
    expect(body.messages[1]?.content).toContain("Où est rangé Dune ?");
    expect(body.messages[1]?.content).toContain("Dune");
    expect(body.messages[1]?.content).not.toContain("cle-secrete");
    expect(JSON.stringify(body)).not.toContain("cle-secrete");
  });

  it("accepte une URL personnalisée et un JSON entouré de balises", async () => {
    const { calls, fetchMock } = mockFetch(() =>
      responseJson({
        choices: [
          {
            message: {
              content:
                "```json\n" +
                generatedContent({
                  answer: "Voici un livre.",
                  books: [],
                }) +
                "\n```",
            },
          },
        ],
      }),
    );
    const generator = createOpenAiCompatibleAssistantGenerator({
      apiKey: "cle",
      model: "modele",
      baseUrl: "https://fournisseur.exemple/v1/",
      fetch: fetchMock,
    });
    await expect(generator.generate(INPUT)).resolves.toEqual({
      answer: "Voici un livre.",
      books: [],
      externalBooks: [],
    });
    expect(calls[0]?.url).toBe("https://fournisseur.exemple/v1/chat/completions");
  });

  it("transmet les livres hors bibliothèque et accepte leurs identifiants", async () => {
    const external = {
      id: "external-1",
      title: "Les Fourmis",
      author: "Bernard Werber",
      isbn: "9782253067377",
      description: "Un roman où les fourmis ont une civilisation.",
      tags: ["roman"],
      cover: null,
      source: "Open Library",
    };
    const input: AssistantGenerationInput = {
      ...INPUT,
      books: [],
      externalBooks: [external],
      externalStatus: "found",
    };
    const { calls, fetchMock } = mockFetch(() =>
      responseJson({
        choices: [
          {
            message: {
              content: generatedContent({
                answer: "Les Fourmis n'est pas dans vos bibliothèques.",
                books: [],
                externalBooks: [{ id: "external-1", reason: "Le titre correspond." }],
              }),
            },
          },
        ],
      }),
    );
    const generator = createOpenAiCompatibleAssistantGenerator({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });
    await expect(generator.generate(input)).resolves.toEqual({
      answer: "Les Fourmis n'est pas dans vos bibliothèques.",
      books: [],
      externalBooks: [{ id: "external-1", reason: "Le titre correspond." }],
    });
    const body = calls[0]?.body as { messages: Array<{ content: string }> };
    expect(body.messages[0]?.content).toContain("livresHorsBibliotheque");
    expect(body.messages[0]?.content).toContain("Pour un livre externe, cite sa source");
    expect(body.messages[1]?.content).toContain('"livresHorsBibliotheque"');
    expect(body.messages[1]?.content).toContain('"source":"Open Library"');
    expect(body.messages[1]?.content).toContain('"statut":"trouvée"');
  });

  it("lit un objet JSON entouré de texte", async () => {
    const { fetchMock } = mockFetch(() =>
      responseJson({
        choices: [
          {
            message: {
              content: `Voici : ${generatedContent({
                answer: "Réponse.",
                books: [],
              })} Merci.`,
            },
          },
        ],
      }),
    );
    const generator = createOpenAiCompatibleAssistantGenerator({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });
    await expect(generator.generate(INPUT)).resolves.toEqual({
      answer: "Réponse.",
      books: [],
      externalBooks: [],
    });
  });

  it("rejette une erreur HTTP, une réponse vide ou un contenu invalide", async () => {
    const generatorFor = (response: Response) =>
      createOpenAiCompatibleAssistantGenerator({
        apiKey: "cle",
        model: "modele",
        fetch: async () => response,
      });
    await expect(
      generatorFor(responseJson({ error: "panne" }, 503)).generate(INPUT),
    ).rejects.toThrow("Fournisseur IA indisponible (503).");
    await expect(
      generatorFor(responseJson({ choices: [{ message: { content: null } }] })).generate(INPUT),
    ).rejects.toThrow("Réponse vide");
    await expect(
      generatorFor(responseJson({ choices: [{ message: { content: "pas du json" } }] })).generate(
        INPUT,
      ),
    ).rejects.toThrow("illisible");
    await expect(
      generatorFor(
        responseJson({
          choices: [
            {
              message: {
                content: generatedContent({ answer: "", books: [] }),
              },
            },
          ],
        }),
      ).generate(INPUT),
    ).rejects.toThrow("invalide");
    await expect(
      generatorFor(responseJson({ choices: [] })).generate(INPUT),
    ).rejects.toThrow("illisible");
  });

  it("injecte le contexte, les résultats proches et une description bornée", () => {
    const messages = buildAssistantMessages(INPUT);
    expect(messages[0]?.content).toContain("nombre de pages");
    expect(messages[0]?.content).toContain("avis");
    expect(messages[0]?.content).toContain("notes personnelles");
    expect(messages[1]?.content).toContain('"resultatsProches":true');
    expect(messages[1]?.content).toContain('"listePartielle":true');
    expect(messages[1]?.content).toContain('"bibliotheques":2');
    expect(messages[1]?.content).toContain('"livres":5');
    expect(messages[1]?.content).toContain('"titre":"Dune"');
    expect(messages[1]?.content).toContain('"resume":"Sur Arrakis.');
    expect(messages[1]?.content).toContain("…");
    expect(messages[1]?.content).toContain('"sens":"prêté"');
    expect(messages[1]?.content).toContain('"personne":"Camille"');
    expect(messages[1]?.content).not.toContain('"review"');
    expect(messages[1]?.content).not.toContain('"note"');
    expect(messages[1]?.content).not.toContain("avis personnel");
  });

  it("ne transmet pas de description vide et respecte la limite de quatre livres", async () => {
    const blank: AssistantBook = { ...BOOK, description: "   " };
    const input: AssistantGenerationInput = {
      ...INPUT,
      books: [blank, ...Array.from({ length: 4 }, (_, index) => ({ ...BOOK, id: `b${index + 2}` }))],
    };
    const { calls, fetchMock } = mockFetch(() =>
      responseJson({
        choices: [
          {
            message: {
              content: generatedContent({
                answer: "Cinq livres.",
                books: [
                  { id: "b1", reason: "1" },
                  { id: "b2", reason: "2" },
                  { id: "b3", reason: "3" },
                  { id: "b4", reason: "4" },
                  { id: "b5", reason: "5" },
                ],
              }),
            },
          },
        ],
      }),
    );
    const generator = createOpenAiCompatibleAssistantGenerator({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });
    await expect(generator.generate(input)).rejects.toThrow("invalide");
    const body = calls[0]?.body as { messages: Array<{ content: string }> };
    expect(body.messages[1]?.content).toContain('"resume":null');
  });

  it("propose jusqu'à trois titres candidats à partir d'un indice", async () => {
    const { calls, fetchMock } = mockFetch(() =>
      responseJson({
        choices: [
          {
            message: {
              content: generatedContent({
                queries: ["Dragon Ball", "Dragon Ball", "Naruto", "One Piece"],
              }),
            },
          },
        ],
      }),
    );
    const generator = createOpenAiCompatibleAssistantGenerator({
      apiKey: "cle-secrete",
      model: "modele",
      baseUrl: "https://oai.exemple.test/v1",
      fetch: fetchMock,
    });
    const question = "Tu connais un shonen avec un personnage qui s’appelle Bulma ?";

    const queries = await generator.proposeExternalQueries?.(question);

    expect(queries).toEqual(["Dragon Ball", "Naruto", "One Piece"]);
    const call = calls[0];
    if (!call) throw new Error("Appel de planification absent.");
    expect(call.url).toBe("https://oai.exemple.test/v1/chat/completions");
    expect(call.headers.get("authorization")).toBe("Bearer cle-secrete");
    const body = call.body as {
      model: string;
      messages: Array<{ role: string; content: string }>;
      temperature: number;
      response_format: { type: string };
    };
    expect(body.model).toBe("modele");
    expect(body.temperature).toBe(0.1);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[0]?.role).toBe("system");
    expect(body.messages[0]?.content).toContain("jusqu'à trois titres");
    expect(body.messages[0]?.content).toContain("vérifiés");
    expect(body.messages[1]?.content).toContain(question);
    expect(JSON.stringify(body)).not.toContain("cle-secrete");
  });

  it("accepte une liste vide et refuse une proposition illisible", async () => {
    const empty = createOpenAiCompatibleAssistantGenerator({
      apiKey: "cle",
      model: "modele",
      fetch: mockFetch(() =>
        responseJson({
          choices: [{ message: { content: generatedContent({ queries: [] }) } }],
        }),
      ).fetchMock,
    });
    await expect(empty.proposeExternalQueries?.("Question")).resolves.toEqual([]);

    const invalid = createOpenAiCompatibleAssistantGenerator({
      apiKey: "cle",
      model: "modele",
      fetch: mockFetch(() =>
        responseJson({
          choices: [{ message: { content: generatedContent({ queries: "Dragon Ball" }) } }],
        }),
      ).fetchMock,
    });
    await expect(invalid.proposeExternalQueries?.("Question")).rejects.toThrow(/Proposition/);
  });
});
