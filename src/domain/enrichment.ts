import { normalizeTags } from "./library.js";

/** Limite de tags acceptée par l'API et le stockage. */
export const MAX_BOOK_TAGS = 30;

/** Champs bibliographiques d'un livre existant utiles à la reprise des métadonnées. */
export interface EnrichableBook {
  readonly id: string;
  readonly author: string;
  readonly isbn: string | null;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly cover: string | null;
}

/** Informations récupérées par ISBN auprès des fournisseurs. */
export interface BookEnrichmentSource {
  readonly author: string;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly cover: string | null;
}

/** Champs à compléter sur un livre existant ; les champs déjà renseignés ne sont jamais écrasés. */
export interface BookEnrichmentPatch {
  readonly author?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly cover?: string;
}

function cleanOptionalText(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * Complète un livre existant avec les informations récupérées : seuls les champs vides
 * sont renseignés, les tags récupérés sont ajoutés aux tags existants sans doublon.
 * Retourne `null` quand aucune information ne peut être ajoutée.
 */
export function planBookEnrichment(
  book: EnrichableBook,
  source: BookEnrichmentSource,
): BookEnrichmentPatch | null {
  const patch: {
    author?: string;
    description?: string;
    tags?: readonly string[];
    cover?: string;
  } = {};

  const author = cleanOptionalText(source.author);
  if (book.author.trim() === "" && author !== null) patch.author = author;

  const description = cleanOptionalText(source.description);
  if (cleanOptionalText(book.description) === null && description !== null) {
    patch.description = description;
  }

  const tags = normalizeTags([...book.tags, ...source.tags]).slice(0, MAX_BOOK_TAGS);
  const tagsChanged =
    tags.length !== book.tags.length || tags.some((tag, index) => tag !== book.tags[index]);
  if (tagsChanged) patch.tags = tags;

  const cover = cleanOptionalText(source.cover);
  if (cleanOptionalText(book.cover) === null && cover !== null) patch.cover = cover;

  return Object.keys(patch).length === 0 ? null : patch;
}
