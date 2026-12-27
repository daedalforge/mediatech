import { MAX_BOOK_TAGS } from "../domain/enrichment.js";
import { normalizeIsbn } from "../domain/isbn.js";
import { normalizeTags } from "../domain/library.js";
import type { Book } from "../domain/types.js";
import type { BookMetadata } from "../shared/api.js";
import { descriptionQuery, selectDescription } from "./description-lookup.js";

export type MissingMetadataField = "author" | "description" | "tags";

export interface MissingInfoState {
  readonly isbn: string;
  readonly title: string;
  readonly author: string;
  readonly tags: readonly string[];
  readonly description: string;
  readonly hasCover: boolean;
}

export interface MissingInfoPlan {
  readonly needsAuthor: boolean;
  readonly needsDescription: boolean;
  readonly needsTags: boolean;
  readonly needsCover: boolean;
  readonly searchCover: boolean;
  readonly needsMetadata: boolean;
  readonly metadataQuery: string | null;
  readonly hasMissing: boolean;
  readonly canSearch: boolean;
}

export interface MissingMetadataPatch {
  readonly author?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly filled: readonly MissingMetadataField[];
}

/** Résultat d'une récupération des informations manquantes, prêt à être affiché. */
export interface MissingInfoOutcome {
  readonly filled: readonly string[];
  readonly failures: readonly string[];
}

/** Construit l'état de récupération à partir d'un livre enregistré. */
export function missingInfoStateForBook(
  book: Pick<Book, "title" | "author" | "isbn" | "tags" | "description" | "cover">,
): MissingInfoState {
  return {
    isbn: book.isbn ?? "",
    title: book.title,
    author: book.author,
    tags: book.tags,
    description: book.description ?? "",
    hasCover: book.cover !== null,
  };
}

/** Formate le compte rendu d'une récupération, succès partiels et échecs compris. */
export function missingInfoMessage(
  filled: readonly string[],
  failures: readonly string[],
): { readonly text: string; readonly error: boolean } {
  const failureDetail = failures.join(" ; ").replace(/[.\s]+$/, "");
  if (filled.length > 0) {
    const singular = filled.length === 1;
    const message = `Information${singular ? "" : "s"} manquante${singular ? "" : "s"} récupérée${singular ? "" : "s"} : ${filled.join(", ")}.`;
    return {
      text: failures.length === 0 ? message : `${message} ${failureDetail}.`,
      error: failures.length > 0,
    };
  }
  return {
    text:
      failures.length > 0
        ? `${failureDetail}.`.replace(/^./, (char) => char.toUpperCase())
        : "Aucune information manquante trouvée.",
    error: failures.length > 0,
  };
}

/** Détermine les champs vides et l'action de recherche correspondante. */
export function planMissingInfo(state: MissingInfoState): MissingInfoPlan {
  const needsAuthor = state.author.trim() === "";
  const needsDescription = state.description.trim() === "";
  const needsTags = normalizeTags(state.tags).length === 0;
  const needsMetadata = needsAuthor || needsDescription || needsTags;
  const metadataQuery = needsMetadata
    ? descriptionQuery({ isbn: state.isbn, title: state.title, author: state.author })
    : null;
  const needsCover = !state.hasCover;
  const searchCover = needsCover && normalizeIsbn(state.isbn) !== null;
  return {
    needsAuthor,
    needsDescription,
    needsTags,
    needsCover,
    searchCover,
    needsMetadata,
    metadataQuery,
    hasMissing: needsMetadata || needsCover,
    canSearch: (needsMetadata && metadataQuery !== null) || searchCover,
  };
}

function preferredResults(
  results: readonly BookMetadata[],
  isbn: string,
): readonly BookMetadata[] {
  const requested = normalizeIsbn(isbn);
  if (requested === null) return results;
  const matching = results.filter(
    (result) => result.isbn !== null && normalizeIsbn(result.isbn) === requested,
  );
  return matching.length > 0 ? matching : results;
}

/**
 * Complète uniquement les champs vides à partir des résultats, sans jamais écraser la
 * saisie. La description priorise le résultat portant l'ISBN demandé.
 */
export function selectMissingMetadata(
  results: readonly BookMetadata[],
  state: MissingInfoState,
): MissingMetadataPatch {
  const candidates = preferredResults(results, state.isbn);
  const patch: {
    author?: string;
    description?: string;
    tags?: readonly string[];
    filled: MissingMetadataField[];
  } = { filled: [] };

  if (state.author.trim() === "") {
    const author = candidates.find((candidate) => candidate.author.trim() !== "")?.author.trim();
    if (author !== undefined) {
      patch.author = author;
      patch.filled.push("author");
    }
  }

  if (state.description.trim() === "") {
    const description = selectDescription(results, state.isbn);
    if (description !== null) {
      patch.description = description;
      patch.filled.push("description");
    }
  }

  if (normalizeTags(state.tags).length === 0) {
    const tags = candidates.find((candidate) => candidate.tags.length > 0)?.tags;
    if (tags !== undefined) {
      const normalized = normalizeTags(tags).slice(0, MAX_BOOK_TAGS);
      if (normalized.length > 0) {
        patch.tags = normalized;
        patch.filled.push("tags");
      }
    }
  }

  return patch;
}
