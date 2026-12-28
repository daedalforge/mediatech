import { describe, expect, it } from "vitest";
import type { FetchLike } from "../metadata/provider.js";
import { createOpenAiCompatibleVisionReader } from "./vision.js";

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

interface CapturedRequest {
  readonly url: URL;
  readonly headers: Headers;
  readonly body: unknown;
}

function mockFetch(
  handler: (request: CapturedRequest) => Response,
): { readonly calls: CapturedRequest[]; readonly fetchMock: FetchLike } {
  const calls: CapturedRequest[] = [];
  const fetchMock: FetchLike = async (input, init) => {
    const request: CapturedRequest = {
      url: new URL(String(input)),
      headers: new Headers(init?.headers),
      body: init?.body ?? null,
    };
    calls.push(request);
    return handler(request);
  };
  return { calls, fetchMock };
}

describe("fournisseur de lecture de photo compatible OpenAI", () => {
  it("envoie l'image en data URL, le modèle et la clé uniquement dans l'en-tête", async () => {
    const { calls, fetchMock } = mockFetch(() =>
      jsonResponse({ choices: [{ message: { content: "  Un roman où les fourmis ont une civilisation.  " } }] }),
    );
    const reader = createOpenAiCompatibleVisionReader({
      apiKey: "cle-test",
      model: "qwen3-vl-30b-a3b",
      baseUrl: "https://oai.exemple.test/v1/",
      fetch: fetchMock,
    });

    const text = await reader.readDescription(new Uint8Array([1, 2, 3]), "image/jpeg");

    expect(text).toBe("Un roman où les fourmis ont une civilisation.");
    expect(calls).toHaveLength(1);
    const call = calls[0];
    if (!call) throw new Error("Appel de lecture absent.");
    expect(call.url.origin + call.url.pathname).toBe(
      "https://oai.exemple.test/v1/chat/completions",
    );
    expect(call.headers.get("authorization")).toBe("Bearer cle-test");
    expect(call.headers.get("content-type")).toBe("application/json");
    const body = JSON.parse(String(call.body)) as {
      model: string;
      messages: Array<{
        role: string;
        content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
      }>;
      response_format?: unknown;
    };
    expect(body.model).toBe("qwen3-vl-30b-a3b");
    expect(body.response_format).toBeUndefined();
    expect(body.messages[0]?.role).toBe("system");
    const user = body.messages[1];
    expect(user?.role).toBe("user");
    expect(Array.isArray(user?.content)).toBe(true);
    const image = (user?.content as Array<{ image_url?: { url: string } }>)[1]?.image_url;
    expect(image?.url).toBe("data:image/jpeg;base64,AQID");
    expect(JSON.stringify(body)).not.toContain("cle-test");
  });

  it("adapte le type MIME de la data URL", async () => {
    const { calls, fetchMock } = mockFetch(() =>
      jsonResponse({ choices: [{ message: { content: "Texte" } }] }),
    );
    const reader = createOpenAiCompatibleVisionReader({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });

    await reader.readDescription(new Uint8Array([1]), "image/png");
    await reader.readDescription(new Uint8Array([1]), "image/webp");

    const urls = calls.map((call) => {
      const body = JSON.parse(String(call.body)) as {
        messages: Array<{ content: Array<{ image_url?: { url: string } }> }>;
      };
      return body.messages[1]?.content[1]?.image_url?.url ?? "";
    });
    expect(urls).toEqual([
      "data:image/png;base64,AQ==",
      "data:image/webp;base64,AQ==",
    ]);
  });

  it("accepte une réponse vide quand aucun texte n'est lisible", async () => {
    const { fetchMock } = mockFetch(() =>
      jsonResponse({ choices: [{ message: { content: null } }] }),
    );
    const reader = createOpenAiCompatibleVisionReader({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });

    await expect(reader.readDescription(new Uint8Array([1]), "image/jpeg")).resolves.toBe("");
  });

  it("signale une erreur du fournisseur sans exposer le corps de la réponse", async () => {
    const { fetchMock } = mockFetch(() =>
      jsonResponse({ error: "secret fournisseur" }, 503),
    );
    const reader = createOpenAiCompatibleVisionReader({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });

    await expect(reader.readDescription(new Uint8Array([1]), "image/jpeg")).rejects.toThrow(
      "Lecture de la photo indisponible (503).",
    );
  });

  it("refuse une réponse de lecture illisible", async () => {
    const { fetchMock } = mockFetch(() => jsonResponse({ choices: [] }));
    const reader = createOpenAiCompatibleVisionReader({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });

    await expect(reader.readDescription(new Uint8Array([1]), "image/jpeg")).rejects.toThrow(
      "Réponse de lecture de la photo illisible.",
    );
  });
});
