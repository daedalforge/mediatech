import { z } from "zod";
import { MAX_LIBRARY_NAME_LENGTH } from "../../domain/accounts.js";

const libraryNameSchema = z
  .string()
  .trim()
  .min(1, "Le nom de la bibliothèque est obligatoire.")
  .max(MAX_LIBRARY_NAME_LENGTH, "Le nom de la bibliothèque est trop long.");

export const createLibrarySchema = z.object({ name: libraryNameSchema }).strict();

export const updateLibrarySchema = z.object({ name: libraryNameSchema }).strict();

export const libraryIdParamsSchema = z.object({
  libraryId: z.string().trim().min(1, "Identifiant manquant.").max(100, "Identifiant trop long."),
});
