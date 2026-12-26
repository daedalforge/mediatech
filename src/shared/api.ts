/** Contrats JSON partagés entre l'API et l'interface. */
import type { BookType, Library, Rating, ReadingStatus, User } from "../domain/types.js";

/** Livre candidat renvoyé par la recherche de métadonnées. */
export interface BookMetadata {
  readonly title: string;
  readonly author: string;
  readonly isbn: string | null;
  readonly type: BookType;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly cover: string | null;
}

/** Corps accepté par `POST /api/libraries/:libraryId/books`. */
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

/** Corps accepté par `PATCH /api/libraries/:libraryId/books/:id`. */
export type UpdateBookPayload = Partial<CreateBookPayload>;

/** Corps accepté par `POST /api/auth/register`. */
export interface RegisterPayload {
  displayName: string;
  email: string;
  password: string;
}

/** Corps accepté par `POST /api/auth/login`. */
export interface LoginPayload {
  email: string;
  password: string;
}

/** Réponse des routes d'authentification et de session. */
export interface AuthResponse {
  readonly user: User;
}

/** Corps accepté par `POST /api/libraries`. */
export interface CreateLibraryPayload {
  name: string;
}

/** Corps accepté par `PATCH /api/libraries/:libraryId`. */
export type UpdateLibraryPayload = CreateLibraryPayload;

/** Bibliothèque renvoyée par l'API (le propriétaire est l'utilisateur connecté). */
export type LibraryResponse = Library;

/** Forme unique des erreurs API. */
export interface ApiError {
  readonly error: string;
}
