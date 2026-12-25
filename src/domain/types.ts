/**
 * Types du domaine métier de Mediatech — carnet de lecture.
 * Règles et vocabulaire : docs/BUSINESS.md.
 */

export const BOOK_TYPES = ["novel", "comic", "manga", "essay", "other"] as const;
export type BookType = (typeof BOOK_TYPES)[number];

export const READING_STATUSES = ["to-read", "reading", "read"] as const;
export type ReadingStatus = (typeof READING_STATUSES)[number];

/** Note de 1 à 5 étoiles. */
export type Rating = 1 | 2 | 3 | 4 | 5;

/** Entrée du carnet de lecture. */
export interface Book {
  id: string;
  title: string;
  /** Auteur ou autrice ; chaîne vide si non renseigné. */
  author: string;
  type: BookType;
  status: ReadingStatus;
  rating: Rating | null;
  /** Avis personnel, sans mise en forme. */
  review: string | null;
  /** Date d'ajout au carnet (AAAA-MM-JJ). */
  addedOn: string;
  /** Date de début de la lecture en cours (AAAA-MM-JJ). */
  startedOn: string | null;
  /** Date de fin de la dernière lecture (AAAA-MM-JJ). */
  finishedOn: string | null;
}
