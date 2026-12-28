import { z } from "zod";
import { BOOK_DESCRIPTION_MAX_LENGTH, READING_STATUSES } from "../../domain/types.js";
import { isAllowedCoverReference } from "../../shared/covers.js";

const ratingSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);
const titleSchema = z
  .string()
  .trim()
  .min(1, "Le titre est obligatoire.")
  .max(120, "Le titre ne peut pas dépasser 120 caractères.");
const authorSchema = z.string().trim().max(80, "Le nom de l'auteur est trop long.");
const isbnSchema = z.string().trim().max(32, "L'ISBN est trop long.");
const coverSchema = z
  .string()
  .trim()
  .max(2048, "L'URL de la couverture est trop longue.")
  .refine(isAllowedCoverReference, "L'URL de la couverture est invalide.");
const tagsSchema = z
  .array(z.string().trim().max(80, "Un tag est trop long."))
  .max(30, "Le livre ne peut pas avoir plus de 30 tags.");
const locationIdSchema = z.string().trim().min(1, "Identifiant d'emplacement manquant.").max(100, "Identifiant d'emplacement trop long.");

export const createBookSchema = z
  .object({
    title: titleSchema,
    author: authorSchema.optional(),
    isbn: isbnSchema.nullable().optional(),
    status: z.enum(READING_STATUSES).default("to-read"),
    rating: ratingSchema.nullable().optional(),
    review: z.string().max(2000, "L'avis est trop long.").nullable().optional(),
    description: z
      .string()
      .max(BOOK_DESCRIPTION_MAX_LENGTH, "La description est trop longue.")
      .nullable()
      .optional(),
    tags: tagsSchema.optional(),
    cover: coverSchema.nullable().optional(),
    locationId: locationIdSchema.nullable().optional(),
  })
  .strict();

export const updateBookSchema = z
  .object({
    title: titleSchema.optional(),
    author: authorSchema.optional(),
    isbn: isbnSchema.nullable().optional(),
    status: z.enum(READING_STATUSES).optional(),
    rating: ratingSchema.nullable().optional(),
    review: z.string().max(2000, "L'avis est trop long.").nullable().optional(),
    description: z
      .string()
      .max(BOOK_DESCRIPTION_MAX_LENGTH, "La description est trop longue.")
      .nullable()
      .optional(),
    tags: tagsSchema.optional(),
    cover: coverSchema.nullable().optional(),
    locationId: locationIdSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Aucune modification fournie." });

const idSchema = z.string().trim().min(1, "Identifiant manquant.").max(100, "Identifiant trop long.");

export const libraryBooksParamsSchema = z.object({ libraryId: idSchema });

export const bookParamsSchema = z.object({ libraryId: idSchema, id: idSchema });
