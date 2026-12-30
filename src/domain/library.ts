import { isbn13FromIsbn10, normalizeIsbn } from "./isbn.js";
import { READING_STATUSES } from "./types.js";
import type { Book, BookPatch, LoanView, Location, NewBook, Rating, ReadingStatus } from "./types.js";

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

/** Nettoie un titre pour comparer les doublons : accents, casse, ponctuation et espaces ignorés. */
export function normalizeBookTitle(value: string): string {
  return foldText(value)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Ramène un ISBN valide à sa forme ISBN-13 pour comparer ISBN-10 et ISBN-13. */
export function canonicalIsbn(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const normalized = normalizeIsbn(value);
  if (normalized === null) return null;
  return normalized.length === 10 ? isbn13FromIsbn10(normalized) : normalized;
}

/** Champs du livre en cours de saisie utilisés pour repérer un doublon. */
export interface DuplicateLookup {
  readonly title: string;
  readonly isbn?: string | null | undefined;
}

/** Raison de la correspondance entre le livre en cours de saisie et un livre existant. */
export type DuplicateMatchKind = "isbn" | "title";

/** Livre déjà présent qui correspond au livre en cours de saisie. */
export interface DuplicateMatch {
  readonly book: Book;
  readonly kind: DuplicateMatchKind;
}

/**
 * Repère les livres d'une bibliothèque qui correspondent déjà au livre en cours de saisie :
 * même ISBN valide (ISBN-10 et ISBN-13 équivalents) ou même titre normalisé.
 */
export function findDuplicateBooks(
  candidate: DuplicateLookup,
  books: readonly Book[],
): DuplicateMatch[] {
  const candidateIsbn = canonicalIsbn(candidate.isbn);
  const candidateTitle = normalizeBookTitle(candidate.title);
  const matches: DuplicateMatch[] = [];
  for (const book of books) {
    if (candidateIsbn !== null && canonicalIsbn(book.isbn) === candidateIsbn) {
      matches.push({ book, kind: "isbn" });
    } else if (candidateTitle !== "" && normalizeBookTitle(book.title) === candidateTitle) {
      matches.push({ book, kind: "title" });
    }
  }
  return matches;
}

function searchableText(book: Book, locationPath = "", loanText = ""): string {
  const isbn = book.isbn ?? "";
  const parts = [
    book.title,
    book.author,
    isbn,
    isbn.replace(/[^0-9x]/gi, ""),
    book.description ?? "",
    book.tags.join(" "),
    locationPath,
    loanText,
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
 * Recherche globale : titre, auteur, ISBN, description, tags, emplacement et prêt en cours.
 * Insensible à la casse et aux accents ; tous les mots de la requête doivent apparaître.
 */
export function matchesSearch(
  book: Book,
  query: string,
  locationPath = "",
  loanText = "",
): boolean {
  const tokens = foldText(query)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter((token) => token !== "");
  if (tokens.length === 0) return true;
  const haystack = searchableText(book, locationPath, loanText);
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

export interface LibraryTagStat {
  readonly name: string;
  readonly count: number;
}

export interface LibraryStats {
  readonly total: number;
  readonly read: number;
  readonly reading: number;
  readonly toRead: number;
  readonly readPercent: number;
  readonly readingPercent: number;
  readonly averageRating: number | null;
  readonly ratedCount: number;
  readonly activeLoanCount: number;
  readonly locationCount: number;
  readonly unlocatedCount: number;
  readonly topTags: readonly LibraryTagStat[];
}

/**
 * Calcule les statistiques pures d'une bibliothèque (répartition des statuts,
 * note moyenne, prêts actifs, emplacements, non rangés et principaux tags).
 */
export function libraryStats(
  libraryId: string,
  books: readonly Book[],
  locations: readonly Location[],
  loans: readonly LoanView[],
  topTagsLimit = 6,
): LibraryStats {
  const libraryBooks = books.filter((book) => book.libraryId === libraryId);
  const summary = readingSummary(libraryBooks);
  const bookIds = new Set(libraryBooks.map((book) => book.id));
  let ratingSum = 0;
  let ratedCount = 0;
  let unlocatedCount = 0;
  const tagCounts = new Map<string, number>();

  for (const book of libraryBooks) {
    if (book.rating !== null) {
      ratingSum += book.rating;
      ratedCount += 1;
    }
    if (book.locationId === null) unlocatedCount += 1;
    for (const tag of book.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  let activeLoanCount = 0;
  for (const loan of loans) {
    if (loan.returnedOn === null && bookIds.has(loan.bookId)) {
      activeLoanCount += 1;
    }
  }

  const locationCount = locations.filter((location) => location.libraryId === libraryId).length;
  const topTags = [...tagCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name, "fr"))
    .slice(0, Math.max(0, topTagsLimit));

  return {
    total: summary.total,
    read: summary.read,
    reading: summary.reading,
    toRead: summary.toRead,
    readPercent: summary.total === 0 ? 0 : Math.round((summary.read / summary.total) * 100),
    readingPercent: summary.total === 0 ? 0 : Math.round((summary.reading / summary.total) * 100),
    averageRating: ratedCount === 0 ? null : Math.round((ratingSum / ratedCount) * 10) / 10,
    ratedCount,
    activeLoanCount,
    locationCount,
    unlocatedCount,
    topTags,
  };
}
