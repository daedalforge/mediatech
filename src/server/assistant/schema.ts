import { z } from "zod";
import { ASSISTANT_QUESTION_MAX_LENGTH } from "../../domain/assistant.js";

export const assistantQuestionSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(1, "La question est obligatoire.")
      .max(
        ASSISTANT_QUESTION_MAX_LENGTH,
        `La question ne peut pas dépasser ${ASSISTANT_QUESTION_MAX_LENGTH} caractères.`,
      ),
  })
  .strict();
