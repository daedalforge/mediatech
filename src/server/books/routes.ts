import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createBook, updateBook } from "../../domain/library.js";
import type { Book, Library } from "../../domain/types.js";
import { currentAccount } from "../accounts/guard.js";
import type { LibrariesStore } from "../libraries/repository.js";
import type { LocationsStore } from "../locations/repository.js";
import { validationErrorMessage } from "../validation.js";
import type { BooksStore } from "./repository.js";
import {
  bookParamsSchema,
  createBookSchema,
  libraryBooksParamsSchema,
  updateBookSchema,
} from "./schema.js";

export interface BookRoutesOptions {
  readonly books: BooksStore;
  readonly libraries: LibrariesStore;
  readonly locations: LocationsStore;
  readonly today: () => string;
  readonly newId: () => string;
}

function bookNotFound(bookId: string): { error: string } {
  return { error: `Livre introuvable : ${bookId}.` };
}

function libraryNotFound(libraryId: string): { error: string } {
  return { error: `Bibliothèque introuvable : ${libraryId}.` };
}

function accessibleLibrary(
  options: BookRoutesOptions,
  request: FastifyRequest,
  libraryId: string,
): Library | null {
  return options.libraries.findByIdForUser(libraryId, currentAccount(request).id);
}

function replyLibraryNotFound(reply: FastifyReply, libraryId: string) {
  return reply.code(404).send(libraryNotFound(libraryId));
}

function locationExists(
  options: BookRoutesOptions,
  libraryId: string,
  locationId: string | null | undefined,
): boolean {
  return locationId === null || locationId === undefined || options.locations.findById(libraryId, locationId) !== null;
}

export function registerBookRoutes(app: FastifyInstance, options: BookRoutesOptions): void {
  app.get("/api/libraries/:libraryId/books", async (request, reply) => {
    const params = libraryBooksParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    if (!accessibleLibrary(options, request, params.data.libraryId)) {
      return replyLibraryNotFound(reply, params.data.libraryId);
    }
    return options.books.list(params.data.libraryId, currentAccount(request).id);
  });

  app.get("/api/libraries/:libraryId/books/:id", async (request, reply) => {
    const params = bookParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    if (!accessibleLibrary(options, request, params.data.libraryId)) {
      return replyLibraryNotFound(reply, params.data.libraryId);
    }
    const book = options.books.findById(params.data.libraryId, params.data.id, currentAccount(request).id);
    if (!book) return reply.code(404).send(bookNotFound(params.data.id));
    return book;
  });

  app.post("/api/libraries/:libraryId/books", async (request, reply) => {
    const params = libraryBooksParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    if (!accessibleLibrary(options, request, params.data.libraryId)) {
      return replyLibraryNotFound(reply, params.data.libraryId);
    }
    const parsed = createBookSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    if (!locationExists(options, params.data.libraryId, parsed.data.locationId)) {
      return reply.code(400).send({ error: "Emplacement introuvable dans cette bibliothèque." });
    }
    const book = createBook(
      { ...parsed.data, id: options.newId(), libraryId: params.data.libraryId },
      options.today(),
    );
    options.books.insert(book, currentAccount(request).id);
    return reply.code(201).send(book);
  });

  app.patch("/api/libraries/:libraryId/books/:id", async (request, reply) => {
    const params = bookParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    if (!accessibleLibrary(options, request, params.data.libraryId)) {
      return replyLibraryNotFound(reply, params.data.libraryId);
    }
    const existing = options.books.findById(params.data.libraryId, params.data.id, currentAccount(request).id);
    if (!existing) return reply.code(404).send(bookNotFound(params.data.id));
    const parsed = updateBookSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    if (!locationExists(options, params.data.libraryId, parsed.data.locationId)) {
      return reply.code(400).send({ error: "Emplacement introuvable dans cette bibliothèque." });
    }
    const updated: Book = updateBook(existing, parsed.data, options.today());
    options.books.update(updated, currentAccount(request).id);
    return updated;
  });

  app.delete("/api/libraries/:libraryId/books/:id", async (request, reply) => {
    const params = bookParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    if (!accessibleLibrary(options, request, params.data.libraryId)) {
      return replyLibraryNotFound(reply, params.data.libraryId);
    }
    if (!options.books.delete(params.data.libraryId, params.data.id)) {
      return reply.code(404).send(bookNotFound(params.data.id));
    }
    return reply.code(204).send();
  });
}
