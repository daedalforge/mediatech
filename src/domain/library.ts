import { BOOK_TYPE_LABELS, BOOK_TYPES, READING_STATUSES } from "./types.js";
import type { Book, BookPatch, BookType, NewBook, Rating, ReadingStatus } from "./types.js";

export function isBookType(value: unknown): value is BookType {
  return typeof value === "string" && (BOOK_TYPES as readonly string[]).includes(value);
}

export function isReadingStatus(value: unknown): value is ReadingStatus {
  return typeof value === "string" && (READING_STATUSES as readonly string[]).includes(value);
}

export function isRating(value: unknown): value is Rating {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toLowerCase();
}

function searchableText(book: Book, locationPath = ""): string {
  const isbn = book.isbn ?? "";
  const parts = [
    book.title,
    book.author,
    BOOK_TYPE_LABELS[book.type],
    book.type,
    isbn,
    isbn.replace(/[^0-9x]/gi, ""),
    book.description ?? "",
    book.tags.join(" "),
    locationPath,
  ];
  return foldText(parts.join(" ")).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Nettoie un tag : Unicode NFC, espaces réduits, minuscules. */
export function normalizeTag(tag: string): string {
  return tag.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Retire les tags vides, fusionne les doublons et conserve l'ordre de première apparition. */
export function normalizeTags(tags: readonly string[]): string[] {
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const tag = normalizeTag(raw);
    if (tag !== "" && !seen.has(tag)) {
      seen.add(tag);
      normalized.push(tag);
    }
  }
  return normalized;
}

/** Remplace les tags du livre par leur version normalisée. */
export function setTags(book: Book, tags: readonly string[]): Book {
  const normalized = normalizeTags(tags);
  const unchanged =
    normalized.length === book.tags.length &&
    normalized.every((tag, index) => tag === book.tags[index]);
  return unchanged ? book : { ...book, tags: normalized };
}

/**
 * Recherche globale : titre, auteur, type, ISBN, description, tags et emplacement.
 * Insensible à la casse et aux accents ; tous les mots de la requête doivent apparaître.
 */
export function matchesSearch(book: Book, query: string, locationPath = ""): boolean {
  const tokens = foldText(query)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter((token) => token !== "");
  if (tokens.length === 0) return true;
  const haystack = searchableText(book, locationPath);
  return tokens.every((token) => haystack.includes(token));
}


function cleanOptionalText(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * Crée un livre en appliquant les règles de dates initiales : la date d'ajout est `today`,
 * un statut initial En cours date le début, un statut initial Lu date la fin.
 */
export function createBook(input: NewBook, today: string): Book {
  const status = input.status ?? "to-read";
  return {
    id: input.id,
    libraryId: input.libraryId,
    title: input.title.trim(),
    author: (input.author ?? "").trim(),
    isbn: cleanOptionalText(input.isbn ?? null),
    type: input.type,
    status,
    rating: input.rating ?? null,
    review: cleanOptionalText(input.review ?? null),
    description: cleanOptionalText(input.description ?? null),
    tags: normalizeTags(input.tags ?? []),
    cover: cleanOptionalText(input.cover ?? null),
    locationId: input.locationId ?? null,
    addedOn: today,
    startedOn: status === "reading" ? today : null,
    finishedOn: status === "read" ? today : null,
  };
}

/** Applique une modification partielle en réutilisant les règles pures (statut, note, avis, tags). */
export function updateBook(book: Book, patch: BookPatch, today: string): Book {
  let next = book;
  if (patch.title !== undefined) next = { ...next, title: patch.title.trim() };
  if (patch.author !== undefined) next = { ...next, author: patch.author.trim() };
  if (patch.isbn !== undefined) next = { ...next, isbn: cleanOptionalText(patch.isbn) };
  if (patch.type !== undefined) next = { ...next, type: patch.type };
  if (patch.description !== undefined) {
    next = { ...next, description: cleanOptionalText(patch.description) };
  }
  if (patch.tags !== undefined) next = setTags(next, patch.tags);
  if (patch.cover !== undefined) next = { ...next, cover: cleanOptionalText(patch.cover) };
  if (patch.locationId !== undefined) next = { ...next, locationId: patch.locationId };
  if (patch.rating !== undefined) next = setRating(next, patch.rating);
  if (patch.review !== undefined) next = setReview(next, patch.review);
  if (patch.status !== undefined) next = changeReadingStatus(next, patch.status, today);
  return next;
}

/**
 * Change le statut de lecture d'un livre en appliquant les règles de dates.
 * Retourne le même objet si le statut ne change pas ; ne mute pas le livre.
 */
export function changeReadingStatus(book: Book, nextStatus: ReadingStatus, today: string): Book {
  if (book.status === nextStatus) return book;

  switch (nextStatus) {
    case "to-read":
      return { ...book, status: nextStatus, startedOn: null, finishedOn: null };
    case "reading":
      return { ...book, status: nextStatus, startedOn: today, finishedOn: null };
    case "read":
      return { ...book, status: nextStatus, finishedOn: today };
  }
}

/** Change la note du livre ; `null` efface la note. */
export function setRating(book: Book, rating: Rating | null): Book {
  return book.rating === rating ? book : { ...book, rating };
}

/** Change l'avis du livre ; les espaces superflus sont retirés et un texte vide devient `null`. */
export function setReview(book: Book, review: string | null): Book {
  const trimmed = review === null ? "" : review.trim();
  const next = trimmed === "" ? null : trimmed;
  return book.review === next ? book : { ...book, review: next };
}

export interface ReadingSummary {
  readonly total: number;
  readonly toRead: number;
  readonly reading: number;
  readonly read: number;
}

/** Compte les livres par statut de lecture. */
export function readingSummary(books: readonly Book[]): ReadingSummary {
  const counts: Record<ReadingStatus, number> = { "to-read": 0, reading: 0, read: 0 };
  for (const book of books) counts[book.status] += 1;
  return {
    total: books.length,
    toRead: counts["to-read"],
    reading: counts.reading,
    read: counts.read,
  };
}
