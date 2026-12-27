import {
  buildLocalAssistantAnswer,
  buildLocalExternalAnswer,
  parseAssistantIntent,
  rankAssistantBooks,
  type AssistantBook,
  type AssistantExternalBook,
  type AssistantExternalStatus,
  type AssistantRanking,
  type AssistantSuggestion,
} from "../../domain/assistant.js";
import { canonicalIsbn, normalizeBookTitle } from "../../domain/library.js";
import { withLoanState } from "../../domain/loans.js";
import { locationPathLabels } from "../../domain/locations.js";
import type { Book, Loan, LoanView } from "../../domain/types.js";
import type {
  AssistantBookResult,
  AssistantExternalBookResult,
  AssistantResponse,
  AssistantScope,
  BookMetadata,
} from "../../shared/api.js";
import type { BooksStore } from "../books/repository.js";
import type { LibrariesStore } from "../libraries/repository.js";
import type { LocationsStore } from "../locations/repository.js";
import type { LoansStore } from "../loans/repository.js";
import type {
  AssistantGeneration,
  AssistantGenerationInput,
  AssistantGenerator,
} from "./provider.js";
import type { MetadataProvider } from "../metadata/provider.js";
import { normalizedIsbnQuery } from "../metadata/isbn.js";

const MODEL_CANDIDATE_LIMIT = 30;
const MODEL_FULL_CONTEXT_LIMIT = 60;
const EXTERNAL_RESULT_LIMIT = 3;
const EXTERNAL_SOURCE_FALLBACK = "Catalogue externe";

export interface AssistantServiceOptions {
  readonly books: BooksStore;
  readonly libraries: LibrariesStore;
  readonly locations: LocationsStore;
  readonly loans: LoansStore;
  readonly today: () => string;
  readonly generator?: AssistantGenerator | null;
  readonly metadata?: MetadataProvider | null;
}

interface AssistantContext {
  readonly books: readonly AssistantBook[];
  readonly scope: AssistantScope;
}

interface ModelCandidates {
  readonly books: readonly AssistantBook[];
  readonly externalBooks: readonly AssistantExternalBook[];
  readonly near: boolean;
  readonly externalStatus: AssistantExternalStatus;
}

interface ExternalLookup {
  readonly status: AssistantExternalStatus;
  readonly books: readonly AssistantExternalBook[];
}

interface GeneratedAssistantAnswer {
  readonly answer: string;
  readonly books: readonly AssistantBookResult[];
  readonly externalBooks: readonly AssistantExternalBookResult[];
}

function toAssistantBook(
  book: Book,
  libraryId: string,
  libraryName: string,
  locationLabel: string | null,
  loan: LoanView | null,
): AssistantBook {
  return {
    id: book.id,
    libraryId,
    libraryName,
    title: book.title,
    author: book.author,
    isbn: book.isbn,
    description: book.description,
    tags: book.tags,
    status: book.status,
    rating: book.rating,
    locationLabel,
    loan: loan
      ? {
          direction: loan.direction,
          counterparty: loan.counterparty,
          dueOn: loan.dueOn,
          returnedOn: loan.returnedOn,
          state: loan.state,
        }
      : null,
  };
}

function toBookResult(suggestion: AssistantSuggestion): AssistantBookResult {
  const { book } = suggestion;
  return {
    id: book.id,
    libraryId: book.libraryId,
    libraryName: book.libraryName,
    title: book.title,
    author: book.author,
    status: book.status,
    rating: book.rating,
    locationLabel: book.locationLabel,
    loan: book.loan,
    reason: suggestion.reason,
  };
}

function toExternalBook(metadata: BookMetadata, index: number): AssistantExternalBook {
  return {
    id: `external-${index + 1}`,
    title: metadata.title,
    author: metadata.author,
    isbn: metadata.isbn,
    description: metadata.description,
    tags: metadata.tags,
    cover: metadata.cover,
    source: metadata.source?.trim() || EXTERNAL_SOURCE_FALLBACK,
  };
}

function toExternalBookResult(
  book: AssistantExternalBook,
  reason: string,
): AssistantExternalBookResult {
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    isbn: book.isbn,
    description: book.description,
    tags: book.tags,
    cover: book.cover,
    source: book.source,
    reason,
  };
}

function authorTokens(author: string): string[] {
  return normalizeBookTitle(author).split(" ").filter(Boolean);
}

function authorsLikelyMatch(localAuthor: string, externalAuthor: string): boolean {
  const local = authorTokens(localAuthor);
  const external = authorTokens(externalAuthor);
  if (local.length === 0 || external.length === 0) return true;
  const [shorter, longer] =
    local.length <= external.length ? [local, external] : [external, local];
  return shorter.every((token) => longer.includes(token));
}

function isHeldInLibrary(metadata: BookMetadata, localBooks: readonly AssistantBook[]): boolean {
  const externalIsbn = canonicalIsbn(metadata.isbn);
  const title = normalizeBookTitle(metadata.title);
  return localBooks.some((book) => {
    const localIsbn = canonicalIsbn(book.isbn);
    if (externalIsbn !== null && localIsbn !== null && externalIsbn === localIsbn) return true;
    if (title === "" || title !== normalizeBookTitle(book.title)) return false;
    return authorsLikelyMatch(book.author, metadata.author);
  });
}

function activeLoanFor(loans: readonly Loan[], bookId: string): Loan | null {
  return (
    loans.find((loan) => loan.bookId === bookId && loan.returnedOn === null) ?? null
  );
}

/**
 * Orchestre la recherche RAG : lit les bibliothèques accessibles, classe les livres,
 * tente une rédaction par IA si configurée, puis retombe sur une réponse locale.
 */
export class AssistantService {
  private readonly options: AssistantServiceOptions;
  private readonly generator: AssistantGenerator | null;

  constructor(options: AssistantServiceOptions) {
    this.options = options;
    this.generator = options.generator ?? null;
  }

  private readContext(userId: string): AssistantContext {
    const libraries = this.options.libraries.listForUser(userId);
    const accessibleBooks: AssistantBook[] = [];
    const today = this.options.today();
    for (const library of libraries) {
      const locationLabels = locationPathLabels(this.options.locations.list(library.id));
      const books = this.options.books.list(library.id, userId);
      const loans = this.options.loans.listByLibrary(library.id);
      for (const book of books) {
        const activeLoan = activeLoanFor(loans, book.id);
        accessibleBooks.push(
          toAssistantBook(
            book,
            library.id,
            library.name,
            book.locationId === null ? null : (locationLabels.get(book.locationId) ?? null),
            activeLoan === null ? null : withLoanState(activeLoan, today),
          ),
        );
      }
    }
    return {
      books: accessibleBooks,
      scope: { libraryCount: libraries.length, bookCount: accessibleBooks.length },
    };
  }

  private async lookupExternalQueries(
    queries: readonly string[],
    context: AssistantContext,
  ): Promise<ExternalLookup> {
    const metadata = this.options.metadata ?? null;
    if (metadata === null) return { status: "unavailable", books: [] };
    const books: AssistantExternalBook[] = [];
    const seenIsbns = new Set<string>();
    const seenTitleAuthors = new Set<string>();
    let succeeded = 0;
    let failed = 0;
    for (const query of queries) {
      let results: BookMetadata[];
      try {
        results = await metadata.search(query);
        succeeded += 1;
      } catch {
        failed += 1;
        continue;
      }
      for (const result of results) {
        if (result.title.trim() === "" || isHeldInLibrary(result, context.books)) continue;
        const isbn = canonicalIsbn(result.isbn);
        const titleAuthor = `${normalizeBookTitle(result.title)}|${normalizeBookTitle(result.author)}`;
        if (
          (isbn !== null && seenIsbns.has(isbn)) ||
          seenTitleAuthors.has(titleAuthor)
        ) {
          continue;
        }
        if (isbn !== null) seenIsbns.add(isbn);
        seenTitleAuthors.add(titleAuthor);
        books.push(toExternalBook(result, books.length));
        if (books.length >= EXTERNAL_RESULT_LIMIT) break;
      }
      if (books.length >= EXTERNAL_RESULT_LIMIT) break;
    }
    if (books.length > 0) return { status: "found", books };
    if (failed > 0 && succeeded === 0) return { status: "unavailable", books: [] };
    return { status: "empty", books: [] };
  }

  private async planExternalQueries(question: string): Promise<readonly string[]> {
    const generator = this.generator;
    if (generator === null || typeof generator.proposeExternalQueries !== "function") {
      return [];
    }
    try {
      const queries = await generator.proposeExternalQueries(question);
      const seen = new Set<string>();
      const results: string[] = [];
      for (const raw of queries) {
        const query = raw.replace(/\s+/g, " ").trim();
        if (query === "") continue;
        const key = query.toLocaleLowerCase("fr");
        if (seen.has(key)) continue;
        seen.add(key);
        results.push(query);
        if (results.length >= 3) break;
      }
      return results;
    } catch {
      return [];
    }
  }

  private mergeExternalLookups(
    primary: ExternalLookup,
    secondary: ExternalLookup,
  ): ExternalLookup {
    const books: AssistantExternalBook[] = [];
    const seenIsbns = new Set<string>();
    const seenTitleAuthors = new Set<string>();
    for (const book of [...primary.books, ...secondary.books]) {
      const isbn = canonicalIsbn(book.isbn);
      const titleAuthor = `${normalizeBookTitle(book.title)}|${normalizeBookTitle(book.author)}`;
      if (
        (isbn !== null && seenIsbns.has(isbn)) ||
        seenTitleAuthors.has(titleAuthor)
      ) {
        continue;
      }
      if (isbn !== null) seenIsbns.add(isbn);
      seenTitleAuthors.add(titleAuthor);
      books.push({ ...book, id: `external-${books.length + 1}` });
      if (books.length >= EXTERNAL_RESULT_LIMIT) break;
    }
    return { status: books.length > 0 ? "found" : "empty", books };
  }

  private modelCandidates(
    context: AssistantContext,
    ranking: AssistantRanking,
    external: ExternalLookup,
  ): ModelCandidates | null {
    const localBooks =
      ranking.items.length > 0
        ? ranking.items.slice(0, MODEL_CANDIDATE_LIMIT).map((item) => item.book)
        : external.books.length > 0
          ? []
          : context.books.length > 0 && context.books.length <= MODEL_FULL_CONTEXT_LIMIT
            ? [...context.books]
            : [];
    if (localBooks.length === 0 && external.books.length === 0) return null;
    return {
      books: localBooks,
      externalBooks: external.books,
      near: ranking.items.length > 0 ? ranking.near : localBooks.length > 0,
      externalStatus: external.status,
    };
  }

  private async generate(
    question: string,
    context: AssistantContext,
    candidates: ModelCandidates,
    totalMatched: number,
  ): Promise<GeneratedAssistantAnswer | null> {
    if (this.generator === null) return null;
    const input: AssistantGenerationInput = {
      question,
      books: candidates.books,
      externalBooks: candidates.externalBooks,
      near: candidates.near,
      totalMatched,
      scope: context.scope,
      externalStatus: candidates.externalStatus,
    };
    let generation: AssistantGeneration;
    try {
      generation = await this.generator.generate(input);
    } catch {
      return null;
    }
    const byId = new Map(candidates.books.map((book) => [book.id, book]));
    const seen = new Set<string>();
    const results: AssistantBookResult[] = [];
    for (const generatedBook of generation.books) {
      const book = byId.get(generatedBook.id);
      if (book === undefined) return null;
      if (seen.has(book.id)) continue;
      seen.add(book.id);
      results.push(toBookResult({ book, reason: generatedBook.reason }));
    }
    const externalById = new Map(
      candidates.externalBooks.map((book) => [book.id, book]),
    );
    const seenExternal = new Set<string>();
    const externalResults: AssistantExternalBookResult[] = [];
    for (const generatedBook of generation.externalBooks ?? []) {
      const book = externalById.get(generatedBook.id);
      if (book === undefined) return null;
      if (seenExternal.has(book.id)) continue;
      seenExternal.add(book.id);
      externalResults.push(toExternalBookResult(book, generatedBook.reason));
    }
    return {
      answer: generation.answer,
      books: results,
      externalBooks: externalResults,
    };
  }

  async ask(userId: string, question: string): Promise<AssistantResponse> {
    const context = this.readContext(userId);
    const intent = parseAssistantIntent(question, context.books);
    const ranking = rankAssistantBooks(context.books, intent);
    const shouldSearchExternal =
      intent.externalQuery !== "" &&
      (intent.wantsExternal ||
        intent.wantsClueAnalysis ||
        ranking.items.length === 0 ||
        ranking.near);
    let external: ExternalLookup = shouldSearchExternal
      ? await this.lookupExternalQueries([intent.externalQuery], context)
      : { status: "not-requested", books: [] };
    if (
      shouldSearchExternal &&
      (ranking.items.length === 0 || ranking.near || intent.wantsClueAnalysis) &&
      normalizedIsbnQuery(intent.externalQuery) === null &&
      external.status !== "unavailable" &&
      (external.status === "empty" || intent.wantsClueAnalysis)
    ) {
      const plannedQueries = await this.planExternalQueries(question);
      if (plannedQueries.length > 0) {
        const planned = await this.lookupExternalQueries(plannedQueries, context);
        if (planned.books.length > 0) {
          external = this.mergeExternalLookups(planned, external);
        } else if (external.books.length === 0 && planned.status === "unavailable") {
          external = planned;
        }
      }
    }
    const candidates = this.modelCandidates(context, ranking, external);
    if (this.generator !== null && candidates !== null) {
      const generated = await this.generate(
        question,
        context,
        candidates,
        ranking.total,
      );
      if (generated !== null) {
        const answer =
          external.status === "unavailable" && !/indisponible/i.test(generated.answer)
            ? `${generated.answer} La recherche dans les catalogues externes est momentanément indisponible.`
            : generated.answer;
        return {
          answer,
          books: generated.books,
          externalBooks: generated.externalBooks,
          generatedBy: "model",
          scope: context.scope,
        };
      }
    }
    const local = buildLocalAssistantAnswer(intent, ranking);
    const supplement = buildLocalExternalAnswer(
      external.books,
      external.status,
      local.items.length > 0,
    );
    const answer =
      supplement === ""
        ? local.answer
        : local.items.length === 0
          ? supplement
          : `${local.answer} ${supplement}`;
    return {
      answer,
      books: local.items.map(toBookResult),
      externalBooks: external.books.map((book) =>
        toExternalBookResult(book, "Hors bibliothèque"),
      ),
      generatedBy: "local",
      scope: context.scope,
    };
  }
}
