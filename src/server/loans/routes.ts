import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  createLoan,
  isLoanDateRangeValid,
  returnLoan,
  updateLoan,
  withLoanState,
} from "../../domain/loans.js";
import type { Library } from "../../domain/types.js";
import { currentAccount } from "../accounts/guard.js";
import type { BooksStore } from "../books/repository.js";
import type { LibrariesStore } from "../libraries/repository.js";
import { validationErrorMessage } from "../validation.js";
import type { LoansStore } from "./repository.js";
import {
  bookLoansParamsSchema,
  createLoanSchema,
  libraryLoansParamsSchema,
  loanParamsSchema,
  updateLoanSchema,
} from "./schema.js";

export interface LoanRoutesOptions {
  readonly books: BooksStore;
  readonly libraries: LibrariesStore;
  readonly loans: LoansStore;
  readonly today: () => string;
  readonly newId: () => string;
}

interface Access {
  readonly library: Library;
  readonly bookId: string;
}

function libraryNotFound(libraryId: string): { error: string } {
  return { error: `Bibliothèque introuvable : ${libraryId}.` };
}

function bookNotFound(bookId: string): { error: string } {
  return { error: `Livre introuvable : ${bookId}.` };
}

function loanNotFound(loanId: string): { error: string } {
  return { error: `Prêt introuvable : ${loanId}.` };
}

function isUniqueConstraint(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && code.startsWith("SQLITE_CONSTRAINT");
}

function accessibleLibrary(
  options: LoanRoutesOptions,
  request: FastifyRequest,
  libraryId: string,
): Library | null {
  return options.libraries.findByIdForUser(libraryId, currentAccount(request).id);
}

function replyLibraryNotFound(reply: FastifyReply, libraryId: string): FastifyReply {
  return reply.code(404).send(libraryNotFound(libraryId));
}

function checkBookAccess(
  options: LoanRoutesOptions,
  request: FastifyRequest,
  reply: FastifyReply,
  libraryId: string,
  bookId: string,
): Access | FastifyReply {
  const library = accessibleLibrary(options, request, libraryId);
  if (!library) return replyLibraryNotFound(reply, libraryId);
  if (!options.books.findById(library.id, bookId, currentAccount(request).id)) {
    return reply.code(404).send(bookNotFound(bookId));
  }
  return { library, bookId };
}

export function registerLoanRoutes(app: FastifyInstance, options: LoanRoutesOptions): void {
  app.get("/api/libraries/:libraryId/loans", async (request, reply) => {
    const params = libraryLoansParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const library = accessibleLibrary(options, request, params.data.libraryId);
    if (!library) return replyLibraryNotFound(reply, params.data.libraryId);
    const today = options.today();
    return {
      today,
      loans: options.loans.listByLibrary(library.id).map((loan) => withLoanState(loan, today)),
    };
  });

  app.post("/api/libraries/:libraryId/books/:id/loans", async (request, reply) => {
    const params = bookLoansParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const access = checkBookAccess(options, request, reply, params.data.libraryId, params.data.id);
    if (!("library" in access)) return access;
    const parsed = createLoanSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    const today = options.today();
    const loanedOn = parsed.data.loanedOn ?? today;
    if (!isLoanDateRangeValid(loanedOn, parsed.data.dueOn ?? null)) {
      return reply.code(400).send({
        error: "La date de retour prévue ne peut pas précéder la date du prêt.",
      });
    }
    if (options.loans.findActiveByBook(access.library.id, access.bookId)) {
      return reply.code(409).send({ error: "Ce livre a déjà un prêt en cours." });
    }
    const loan = createLoan(
      {
        id: options.newId(),
        bookId: access.bookId,
        direction: parsed.data.direction,
        counterparty: parsed.data.counterparty,
        loanedOn,
        dueOn: parsed.data.dueOn ?? null,
      },
      today,
    );
    try {
      options.loans.insert(loan);
    } catch (error) {
      if (isUniqueConstraint(error)) {
        return reply.code(409).send({ error: "Ce livre a déjà un prêt en cours." });
      }
      throw error;
    }
    return reply.code(201).send(withLoanState(loan, today));
  });

  app.patch("/api/libraries/:libraryId/books/:id/loans/:loanId", async (request, reply) => {
    const params = loanParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const access = checkBookAccess(options, request, reply, params.data.libraryId, params.data.id);
    if (!("library" in access)) return access;
    const existing = options.loans.findById(
      access.library.id,
      access.bookId,
      params.data.loanId,
    );
    if (!existing) return reply.code(404).send(loanNotFound(params.data.loanId));
    const parsed = updateLoanSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    const updated = updateLoan(existing, parsed.data);
    if (!isLoanDateRangeValid(updated.loanedOn, updated.dueOn, updated.returnedOn)) {
      return reply.code(400).send({
        error: "Les dates du prêt sont incohérentes.",
      });
    }
    options.loans.update(updated);
    return withLoanState(updated, options.today());
  });

  app.post("/api/libraries/:libraryId/books/:id/loans/:loanId/return", async (request, reply) => {
    const params = loanParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const access = checkBookAccess(options, request, reply, params.data.libraryId, params.data.id);
    if (!("library" in access)) return access;
    const existing = options.loans.findById(
      access.library.id,
      access.bookId,
      params.data.loanId,
    );
    if (!existing) return reply.code(404).send(loanNotFound(params.data.loanId));
    if (existing.returnedOn !== null) {
      return reply.code(409).send({ error: "Ce prêt est déjà rendu." });
    }
    const today = options.today();
    if (!isLoanDateRangeValid(existing.loanedOn, existing.dueOn, today)) {
      return reply.code(400).send({
        error: "La date de retour ne peut pas précéder la date du prêt.",
      });
    }
    const returned = returnLoan(existing, today);
    options.loans.update(returned);
    return withLoanState(returned, today);
  });

  app.delete("/api/libraries/:libraryId/books/:id/loans/:loanId", async (request, reply) => {
    const params = loanParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const access = checkBookAccess(options, request, reply, params.data.libraryId, params.data.id);
    if (!("library" in access)) return access;
    if (!options.loans.delete(access.library.id, access.bookId, params.data.loanId)) {
      return reply.code(404).send(loanNotFound(params.data.loanId));
    }
    return reply.code(204).send();
  });
}
