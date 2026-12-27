import { z } from "zod";
import type { AssistantAudioContentType } from "../../shared/assistant.js";
import type { FetchLike } from "../metadata/provider.js";

/** Fournisseur de transcription audio : reçoit un enregistrement et renvoie son texte. */
export interface AssistantTranscriber {
  transcribe(audio: Uint8Array, contentType: AssistantAudioContentType): Promise<string>;
}

export interface OpenAiCompatibleTranscriberOptions {
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl?: string;
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  readonly userAgent?: string;
}

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_USER_AGENT = "Mediatech/0.2 (carnet de lecture personnel)";

const AUDIO_EXTENSIONS: Record<AssistantAudioContentType, string> = {
  "audio/mp4": "m4a",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
};

const transcriptionResponseSchema = z.object({
  text: z.string(),
});

/**
 * Fournisseur compatible avec l'endpoint Audio Transcriptions d'OpenAI.
 * La clé est envoyée uniquement dans l'en-tête Authorization et l'audio n'est pas conservé.
 */
export function createOpenAiCompatibleTranscriber(
  options: OpenAiCompatibleTranscriberOptions,
): AssistantTranscriber {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;

  return {
    async transcribe(audio, contentType) {
      const form = new FormData();
      form.append(
        "file",
        new Blob([audio], { type: contentType }),
        `audio.${AUDIO_EXTENSIONS[contentType]}`,
      );
      form.append("model", options.model);
      const response = await fetchImpl(`${baseUrl}/audio/transcriptions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          Accept: "application/json",
          "User-Agent": userAgent,
        },
        body: form,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        throw new Error(`Transcription indisponible (${response.status}).`);
      }
      const payload: unknown = await response.json();
      const parsed = transcriptionResponseSchema.safeParse(payload);
      if (!parsed.success) throw new Error("Réponse de transcription illisible.");
      return parsed.data.text.trim();
    },
  };
}
