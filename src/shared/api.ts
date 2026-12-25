/** Contrats JSON partagés entre l'API et l'interface. */
import type { BookType, Rating, ReadingStatus } from "../domain/types.js";

/** Livre candidat renvoyé par la recherche de métadonnées (Open Library). */
export interface BookMetadata {
  readonly title: string;
  readonly author: string;
  readonly isbn: string | null;
  readonly type: BookType;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly cover: string | null;
}

/** Corps accepté par `POST /api/books`. */
export interface CreateBookPayload {
  title: string;
  author?: string;
  isbn?: string | null;
  type?: BookType;
  status?: ReadingStatus;
  rating?: Rating | null;
  review?: string | null;
  description?: string | null;
  tags?: readonly string[];
  cover?: string | null;
}

/** Corps accepté par `PATCH /api/books/:id`. */
export type UpdateBookPayload = Partial<CreateBookPayload>;

/** Forme unique des erreurs API. */
export interface ApiError {
  readonly error: string;
}
