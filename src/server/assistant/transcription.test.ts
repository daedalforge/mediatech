import { describe, expect, it } from "vitest";
import type { FetchLike } from "../metadata/provider.js";
import { createOpenAiCompatibleTranscriber } from "./transcription.js";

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

describe("fournisseur de transcription audio compatible OpenAI", () => {
  it("envoie l'audio, le modèle et la clé uniquement dans l'en-tête", async () => {
    const { calls, fetchMock } = mockFetch(() =>
      jsonResponse({ task: "transcribe", success: true, text: "  Tu connais Les Fourmis.  " }),
    );
    const transcriber = createOpenAiCompatibleTranscriber({
      apiKey: "cle-test",
      model: "whisper-large-v3",
      baseUrl: "https://oai.exemple.test/v1/",
      fetch: fetchMock,
    });

    const text = await transcriber.transcribe(
      new Uint8Array([1, 2, 3]),
      "audio/mp4",
    );

    expect(text).toBe("Tu connais Les Fourmis.");
    expect(calls).toHaveLength(1);
    const call = calls[0];
    if (!call) throw new Error("Appel de transcription absent.");
    expect(call.url.origin + call.url.pathname).toBe(
      "https://oai.exemple.test/v1/audio/transcriptions",
    );
    expect(call.headers.get("authorization")).toBe("Bearer cle-test");
    expect(call.headers.get("content-type")).toBeNull();
    expect(call.body).toBeInstanceOf(FormData);
    const form = call.body as FormData;
    expect(form.get("model")).toBe("whisper-large-v3");
    const file = form.get("file");
    if (file === null || typeof file === "string") throw new Error("Fichier audio absent.");
    expect(file.name).toBe("audio.m4a");
    expect(file.type).toBe("audio/mp4");
    expect(file.size).toBe(3);
    expect(JSON.stringify(form)).not.toContain("cle-test");
  });

  it("adapte l'extension au format audio", async () => {
    const { calls, fetchMock } = mockFetch(() => jsonResponse({ text: "Bonjour." }));
    const transcriber = createOpenAiCompatibleTranscriber({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });

    await transcriber.transcribe(new Uint8Array([1]), "audio/webm");
    await transcriber.transcribe(new Uint8Array([1]), "audio/ogg");

    const names = calls.map((call) => {
      const form = call.body as FormData;
      const file = form.get("file");
      return file === null || typeof file === "string" ? "" : file.name;
    });
    expect(names).toEqual(["audio.webm", "audio.ogg"]);
  });

  it("signale une erreur du fournisseur sans exposer le corps de la réponse", async () => {
    const { fetchMock } = mockFetch(() =>
      jsonResponse({ error: "secret fournisseur" }, 503),
    );
    const transcriber = createOpenAiCompatibleTranscriber({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });

    await expect(transcriber.transcribe(new Uint8Array([1]), "audio/mp4")).rejects.toThrow(
      "Transcription indisponible (503).",
    );
  });

  it("refuse une réponse de transcription illisible", async () => {
    const { fetchMock } = mockFetch(() => jsonResponse({ success: true }));
    const transcriber = createOpenAiCompatibleTranscriber({
      apiKey: "cle",
      model: "modele",
      fetch: fetchMock,
    });

    await expect(transcriber.transcribe(new Uint8Array([1]), "audio/mp4")).rejects.toThrow(
      "Réponse de transcription illisible.",
    );
  });
});
