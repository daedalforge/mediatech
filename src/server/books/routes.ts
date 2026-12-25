import type { FastifyInstance } from "fastify";
import { createBook, updateBook } from "../../domain/library.js";
import type { Book } from "../../domain/types.js";
import { validationErrorMessage } from "../validation.js";
import type { BooksStore } from "./repository.js";
import { bookIdParamsSchema, createBookSchema, updateBookSchema } from "./schema.js";

export interface BookRoutesOptions {
  readonly books: BooksStore;
  readonly today: () => string;
  readonly newId: () => string;
}

function notFound(bookId: string): { error: string } {
  return { error: `Livre introuvable : ${bookId}.` };
}

export function registerBookRoutes(app: FastifyInstance, options: BookRoutesOptions): void {
  app.get("/api/books", async (): Promise<Book[]> => options.books.list());

  app.get("/api/books/:id", async (request, reply) => {
    const params = bookIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const book = options.books.findById(params.data.id);
    if (!book) return reply.code(404).send(notFound(params.data.id));
    return book;
  });

  app.post("/api/books", async (request, reply) => {
    const parsed = createBookSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    const book = createBook({ ...parsed.data, id: options.newId() }, options.today());
    options.books.insert(book);
    return reply.code(201).send(book);
  });

  app.patch("/api/books/:id", async (request, reply) => {
    const params = bookIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const existing = options.books.findById(params.data.id);
    if (!existing) return reply.code(404).send(notFound(params.data.id));
    const parsed = updateBookSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    const updated = updateBook(existing, parsed.data, options.today());
    options.books.update(updated);
    return updated;
  });

  app.delete("/api/books/:id", async (request, reply) => {
    const params = bookIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    if (!options.books.delete(params.data.id)) return reply.code(404).send(notFound(params.data.id));
    return reply.code(204).send();
  });
}
