import { z } from "zod";

export const coverIsbnParamsSchema = z.object({
  isbn: z.string().trim().min(1, "ISBN manquant.").max(32, "ISBN trop long."),
});

const coverIdSchema = z.string().trim().min(1, "Identifiant manquant.").max(100, "Identifiant trop long.");

export const coverUploadParamsSchema = z.object({ id: coverIdSchema });

export const libraryCoverParamsSchema = z.object({ libraryId: coverIdSchema });
