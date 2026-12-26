import { z } from "zod";
import { MAX_LOCATION_NAME_LENGTH } from "../../domain/locations.js";

const locationNameSchema = z
  .string()
  .trim()
  .min(1, "Le nom de l'emplacement est obligatoire.")
  .max(MAX_LOCATION_NAME_LENGTH, "Le nom de l'emplacement est trop long.");

const identifierSchema = z.string().trim().min(1, "Identifiant manquant.").max(100, "Identifiant trop long.");

export const libraryLocationsParamsSchema = z.object({
  libraryId: identifierSchema,
});

export const locationParamsSchema = z.object({
  libraryId: identifierSchema,
  locationId: identifierSchema,
});

export const createLocationSchema = z
  .object({
    name: locationNameSchema,
    parentId: identifierSchema.nullable().optional(),
  })
  .strict();

export const updateLocationSchema = z
  .object({
    name: locationNameSchema,
  })
  .strict();
