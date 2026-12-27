import type { FastifyInstance } from "fastify";
import { currentAccount } from "../accounts/guard.js";
import { validationErrorMessage } from "../validation.js";
import { assistantQuestionSchema } from "./schema.js";
import type { AssistantService } from "./service.js";

export interface AssistantRoutesOptions {
  readonly assistant: AssistantService;
}

export function registerAssistantRoutes(
  app: FastifyInstance,
  options: AssistantRoutesOptions,
): void {
  app.post("/api/assistant", async (request, reply) => {
    const parsed = assistantQuestionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    }
    return options.assistant.ask(currentAccount(request).id, parsed.data.question);
  });
}
