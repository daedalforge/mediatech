import { BOOK_TYPES, READING_STATUSES } from "./types.js";
import type { Book, BookType, Rating, ReadingStatus } from "./types.js";

export function isBookType(value: unknown): value is BookType {
  return typeof value === "string" && (BOOK_TYPES as readonly string[]).includes(value);
}

export function isReadingStatus(value: unknown): value is ReadingStatus {
  return typeof value === "string" && (READING_STATUSES as readonly string[]).includes(value);
}

export function isRating(value: unknown): value is Rating {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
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
