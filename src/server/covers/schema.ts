import { z } from "zod";

export const coverIsbnParamsSchema = z.object({
  isbn: z.string().trim().min(1, "ISBN manquant.").max(32, "ISBN trop long."),
});
