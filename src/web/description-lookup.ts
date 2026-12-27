import { normalizeIsbn } from "../domain/isbn.js";
import type { BookMetadata } from "../shared/api.js";

/** Construit la requête de métadonnées qui permet de retrouver le résumé d'un livre. */
export function descriptionQuery(input: {
  readonly isbn: string;
  readonly title: string;
  readonly author: string;
}): string | null {
  const isbn = normalizeIsbn(input.isbn);
  if (isbn !== null) return isbn;
  const title = input.title.trim();
  const author = input.author.trim();
  if (title === "" && author === "") return null;
  return [title, author].filter((part) => part !== "").join(" ");
}

/** Retourne le premier résumé non vide, en priorisant les résultats portant l'ISBN demandé. */
export function selectDescription(
  results: readonly BookMetadata[],
  isbn: string | null,
): string | null {
  const requested = isbn === null ? null : normalizeIsbn(isbn);
  const matching =
    requested === null
      ? results
      : results.filter(
          (result) => result.isbn !== null && normalizeIsbn(result.isbn) === requested,
        );
  const candidates = matching.length > 0 ? matching : results;
  for (const result of candidates) {
    const description = result.description?.trim() ?? "";
    if (description !== "") return description;
  }
  return null;
}
