import type { FastifyInstance } from "fastify";
import { createLibrary, renameLibrary, sameLibraryName } from "../../domain/accounts.js";
import type { Library } from "../../domain/types.js";
import { currentAccount } from "../accounts/guard.js";
import { validationErrorMessage } from "../validation.js";
import type { LibrariesStore } from "./repository.js";
import {
  createLibrarySchema,
  libraryIdParamsSchema,
  updateLibrarySchema,
} from "./schema.js";

export interface LibraryRoutesOptions {
  readonly libraries: LibrariesStore;
  readonly now: () => Date;
  readonly newId: () => string;
}

function notFound(libraryId: string): { error: string } {
  return { error: `Bibliothèque introuvable : ${libraryId}.` };
}

function duplicateName(): { error: string } {
  return { error: "Vous avez déjà une bibliothèque avec ce nom." };
}

function nameAlreadyUsed(
  libraries: LibrariesStore,
  ownerId: string,
  name: string,
  exceptId?: string,
): boolean {
  return libraries
    .listByOwner(ownerId)
    .some((library) => library.id !== exceptId && sameLibraryName(library.name, name));
}

export function registerLibraryRoutes(app: FastifyInstance, options: LibraryRoutesOptions): void {
  app.get("/api/libraries", async (request): Promise<Library[]> => {
    return options.libraries.listByOwner(currentAccount(request).id);
  });

  app.get("/api/libraries/:libraryId", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const library = options.libraries.findByIdForOwner(
      params.data.libraryId,
      currentAccount(request).id,
    );
    if (!library) return reply.code(404).send(notFound(params.data.libraryId));
    return library;
  });

  app.post("/api/libraries", async (request, reply) => {
    const parsed = createLibrarySchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    const owner = currentAccount(request);
    if (nameAlreadyUsed(options.libraries, owner.id, parsed.data.name)) {
      return reply.code(409).send(duplicateName());
    }
    const library = createLibrary(
      { id: options.newId(), ownerId: owner.id, name: parsed.data.name },
      options.now().toISOString(),
    );
    options.libraries.insert(library);
    return reply.code(201).send(library);
  });

  app.patch("/api/libraries/:libraryId", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const owner = currentAccount(request);
    const existing = options.libraries.findByIdForOwner(params.data.libraryId, owner.id);
    if (!existing) return reply.code(404).send(notFound(params.data.libraryId));
    const parsed = updateLibrarySchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    if (nameAlreadyUsed(options.libraries, owner.id, parsed.data.name, existing.id)) {
      return reply.code(409).send(duplicateName());
    }
    const updated = renameLibrary(existing, parsed.data.name);
    options.libraries.rename(updated.id, owner.id, updated.name);
    return updated;
  });

  app.delete("/api/libraries/:libraryId", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const deleted = options.libraries.delete(params.data.libraryId, currentAccount(request).id);
    if (!deleted) return reply.code(404).send(notFound(params.data.libraryId));
    return reply.code(204).send();
  });
}
