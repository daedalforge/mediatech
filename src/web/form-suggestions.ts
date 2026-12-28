import type { Book } from "../domain/types.js";

const COLLATOR = new Intl.Collator("fr-FR", {
  sensitivity: "base",
  numeric: true,
  ignorePunctuation: true,
});

/** Forme comparable d'une valeur de formulaire : casse, accents et ponctuation ignorés. */
export function foldSuggestionText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Valeurs déjà présentes dans la bibliothèque, proposées comme suggestions du formulaire. */
export interface FormSuggestions {
  readonly titles: readonly string[];
  readonly authors: readonly string[];
  readonly isbns: readonly string[];
  readonly tags: readonly string[];
}

function sortedUnique(values: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const value of values) {
    const trimmed = value.trim();
    const key = foldSuggestionText(trimmed);
    if (key === "" || seen.has(key)) continue;
    seen.set(key, trimmed);
  }
  return [...seen.values()].sort((first, second) => COLLATOR.compare(first, second));
}

/**
 * Tags déjà présents dans les livres fournis, dédupliqués et triés.
 * Appelé avec tous les livres accessibles, il réunit les tags de toutes les bibliothèques.
 */
export function tagSuggestions(books: readonly Book[]): readonly string[] {
  return sortedUnique(books.flatMap((book) => book.tags));
}

/** Construit les suggestions partagées de tous les champs texte à partir des livres existants. */
export function formSuggestions(books: readonly Book[]): FormSuggestions {
  const titles: string[] = [];
  const authors: string[] = [];
  const isbns: string[] = [];
  for (const book of books) {
    titles.push(book.title);
    if (book.author.trim() !== "") authors.push(book.author);
    if (book.isbn !== null && book.isbn.trim() !== "") isbns.push(book.isbn);
  }
  return {
    titles: sortedUnique(titles),
    authors: sortedUnique(authors),
    isbns: sortedUnique(isbns),
    tags: [...tagSuggestions(books)],
  };
}

/**
 * Filtre les suggestions qui contiennent la saisie, sans tenir compte de la casse, des accents
 * ni de la ponctuation. Une saisie vide renvoie toutes les valeurs.
 */
export function filterSuggestions(
  values: readonly string[],
  query: string,
): readonly string[] {
  const foldedQuery = foldSuggestionText(query);
  if (foldedQuery === "") return values;
  return values.filter((value) => foldSuggestionText(value).includes(foldedQuery));
}

/** Indique si la saisie correspond exactement à une suggestion existante. */
export function hasExactSuggestion(values: readonly string[], query: string): boolean {
  const foldedQuery = foldSuggestionText(query);
  return foldedQuery !== "" && values.some((value) => foldSuggestionText(value) === foldedQuery);
}
