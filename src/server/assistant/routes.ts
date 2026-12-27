import type { FastifyInstance } from "fastify";
import { ASSISTANT_QUESTION_MAX_LENGTH } from "../../domain/assistant.js";
import {
  ASSISTANT_AUDIO_CONTENT_TYPES,
  ASSISTANT_AUDIO_MAX_BYTES,
  isAssistantAudioContentType,
} from "../../shared/assistant.js";
import { currentAccount } from "../accounts/guard.js";
import { validationErrorMessage } from "../validation.js";
import { assistantQuestionSchema } from "./schema.js";
import type { AssistantService } from "./service.js";
import type { AssistantTranscriber } from "./transcription.js";

export interface AssistantRoutesOptions {
  readonly assistant: AssistantService;
  readonly transcription: AssistantTranscriber | null;
}

export function registerAssistantRoutes(
  app: FastifyInstance,
  options: AssistantRoutesOptions,
): void {
  app.addContentTypeParser(
    [...ASSISTANT_AUDIO_CONTENT_TYPES],
    { parseAs: "buffer", bodyLimit: ASSISTANT_AUDIO_MAX_BYTES },
    (_request, body, done) => {
      done(null, body);
    },
  );

  app.get("/api/assistant/transcription", async () => ({
    available: options.transcription !== null,
  }));

  app.post("/api/assistant/transcription", async (request, reply) => {
    if (options.transcription === null) {
      return reply.code(503).send({ error: "La transcription audio n'est pas configurée." });
    }
    const contentType = request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
    if (!isAssistantAudioContentType(contentType)) {
      return reply.code(415).send({ error: "Format audio non pris en charge." });
    }
    const body: unknown = request.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      return reply.code(400).send({ error: "Enregistrement audio manquant." });
    }
    try {
      const text = await options.transcription.transcribe(body, contentType);
      return { text: text.trim().slice(0, ASSISTANT_QUESTION_MAX_LENGTH) };
    } catch {
      return reply
        .code(502)
        .send({ error: "La transcription audio a échoué. Réessayez ou écrivez votre question." });
    }
  });

  app.post("/api/assistant", async (request, reply) => {
    const parsed = assistantQuestionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    }
    return options.assistant.ask(currentAccount(request).id, parsed.data.question);
  });
}
