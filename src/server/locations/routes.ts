import type { FastifyInstance } from "fastify";
import {
  locationLevelForParent,
  normalizeLocationName,
  sameLocationName,
} from "../../domain/locations.js";
import type { Location } from "../../domain/types.js";
import { currentAccount } from "../accounts/guard.js";
import { validationErrorMessage } from "../validation.js";
import type { LibrariesStore } from "../libraries/repository.js";
import type { LocationsStore } from "./repository.js";
import {
  createLocationSchema,
  libraryLocationsParamsSchema,
  locationParamsSchema,
  updateLocationSchema,
} from "./schema.js";

export interface LocationRoutesOptions {
  readonly libraries: LibrariesStore;
  readonly locations: LocationsStore;
  readonly now: () => Date;
  readonly newId: () => string;
}

function libraryNotFound(libraryId: string): { error: string } {
  return { error: `Bibliothèque introuvable : ${libraryId}.` };
}

function locationNotFound(locationId: string): { error: string } {
  return { error: `Emplacement introuvable : ${locationId}.` };
}

function parentNotFound(locationId: string): { error: string } {
  return { error: `Emplacement parent introuvable : ${locationId}.` };
}

function duplicateLocationName(): { error: string } {
  return { error: "Un emplacement porte déjà ce nom ici." };
}

function isUniqueConstraint(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && code.startsWith("SQLITE_CONSTRAINT");
}

export function registerLocationRoutes(app: FastifyInstance, options: LocationRoutesOptions): void {
  app.get("/api/libraries/:libraryId/locations", async (request, reply) => {
    const params = libraryLocationsParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const library = options.libraries.findByIdForUser(
      params.data.libraryId,
      currentAccount(request).id,
    );
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    return options.locations.list(library.id);
  });

  app.post("/api/libraries/:libraryId/locations", async (request, reply) => {
    const params = libraryLocationsParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const library = options.libraries.findByIdForUser(
      params.data.libraryId,
      currentAccount(request).id,
    );
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    const parsed = createLocationSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });

    const parent = parsed.data.parentId
      ? options.locations.findById(library.id, parsed.data.parentId)
      : null;
    if (parsed.data.parentId && !parent) {
      return reply.code(404).send(parentNotFound(parsed.data.parentId));
    }
    const level = locationLevelForParent(parent);
    if (level === null) {
      return reply.code(400).send({ error: "Une étagère ne peut pas contenir de sous-emplacement." });
    }
    const name = normalizeLocationName(parsed.data.name);
    const sibling = options.locations
      .list(library.id)
      .some(
        (location) =>
          location.parentId === (parent?.id ?? null) && sameLocationName(location.name, name),
      );
    if (sibling) return reply.code(409).send(duplicateLocationName());

    const location: Location = {
      id: options.newId(),
      libraryId: library.id,
      parentId: parent?.id ?? null,
      level,
      name,
      createdAt: options.now().toISOString(),
    };
    try {
      options.locations.insert(location);
    } catch (error) {
      if (isUniqueConstraint(error)) return reply.code(409).send(duplicateLocationName());
      throw error;
    }
    return reply.code(201).send(location);
  });

  app.patch("/api/libraries/:libraryId/locations/:locationId", async (request, reply) => {
    const params = locationParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const library = options.libraries.findByIdForUser(
      params.data.libraryId,
      currentAccount(request).id,
    );
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    const existing = options.locations.findById(library.id, params.data.locationId);
    if (!existing) return reply.code(404).send(locationNotFound(params.data.locationId));
    const parsed = updateLocationSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    const name = normalizeLocationName(parsed.data.name);
    const duplicate = options.locations
      .list(library.id)
      .some(
        (location) =>
          location.id !== existing.id &&
          location.parentId === existing.parentId &&
          sameLocationName(location.name, name),
      );
    if (duplicate) return reply.code(409).send(duplicateLocationName());
    try {
      options.locations.rename(library.id, existing.id, name);
    } catch (error) {
      if (isUniqueConstraint(error)) return reply.code(409).send(duplicateLocationName());
      throw error;
    }
    return { ...existing, name };
  });

  app.delete("/api/libraries/:libraryId/locations/:locationId", async (request, reply) => {
    const params = locationParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const library = options.libraries.findByIdForUser(
      params.data.libraryId,
      currentAccount(request).id,
    );
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    const existing = options.locations.findById(library.id, params.data.locationId);
    if (!existing) return reply.code(404).send(locationNotFound(params.data.locationId));
    options.locations.delete(library.id, existing.id);
    return reply.code(204).send();
  });
}
