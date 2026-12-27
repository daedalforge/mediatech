import {
  buildLocalAssistantAnswer,
  parseAssistantIntent,
  rankAssistantBooks,
  type AssistantBook,
  type AssistantRanking,
  type AssistantSuggestion,
} from "../../domain/assistant.js";
import { withLoanState } from "../../domain/loans.js";
import { locationPathLabels } from "../../domain/locations.js";
import type { Book, Loan, LoanView } from "../../domain/types.js";
import type {
  AssistantBookResult,
  AssistantResponse,
  AssistantScope,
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

const MODEL_CANDIDATE_LIMIT = 30;
const MODEL_FULL_CONTEXT_LIMIT = 60;

export interface AssistantServiceOptions {
  readonly books: BooksStore;
  readonly libraries: LibrariesStore;
  readonly locations: LocationsStore;
  readonly loans: LoansStore;
  readonly today: () => string;
  readonly generator?: AssistantGenerator | null;
}

interface AssistantContext {
  readonly books: readonly AssistantBook[];
  readonly scope: AssistantScope;
}

interface ModelCandidates {
  readonly books: readonly AssistantBook[];
  readonly near: boolean;
}

interface GeneratedAssistantAnswer {
  readonly answer: string;
  readonly books: readonly AssistantBookResult[];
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

  private modelCandidates(
    context: AssistantContext,
    ranking: AssistantRanking,
  ): ModelCandidates | null {
    if (ranking.items.length > 0) {
      return {
        books: ranking.items.slice(0, MODEL_CANDIDATE_LIMIT).map((item) => item.book),
        near: ranking.near,
      };
    }
    if (context.books.length > 0 && context.books.length <= MODEL_FULL_CONTEXT_LIMIT) {
      return { books: context.books, near: true };
    }
    return null;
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
      near: candidates.near,
      totalMatched,
      scope: context.scope,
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
    return { answer: generation.answer, books: results };
  }

  async ask(userId: string, question: string): Promise<AssistantResponse> {
    const context = this.readContext(userId);
    const intent = parseAssistantIntent(question, context.books);
    const ranking = rankAssistantBooks(context.books, intent);
    const candidates = this.modelCandidates(context, ranking);
    if (this.generator !== null && candidates !== null) {
      const generated = await this.generate(
        question,
        context,
        candidates,
        ranking.total,
      );
      if (generated !== null) {
        return {
          answer: generated.answer,
          books: generated.books,
          generatedBy: "model",
          scope: context.scope,
        };
      }
    }
    const local = buildLocalAssistantAnswer(intent, ranking);
    return {
      answer: local.answer,
      books: local.items.map(toBookResult),
      generatedBy: "local",
      scope: context.scope,
    };
  }
}
