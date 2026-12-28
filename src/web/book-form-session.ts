import { isReadingStatus } from "../domain/library.js";
import type { ReadingStatus } from "../domain/types.js";

const STORAGE_PREFIX = "mediatech-book-form-v1";
const STORAGE_VERSION = 1;

export interface BookFormDraft {
  readonly title: string;
  readonly author: string;
  readonly isbn: string;
  readonly status: ReadingStatus;
  readonly tags: readonly string[];
  readonly description: string;
  readonly cover: string | null;
  readonly locationId: string | null;
  /** Bibliothèque de destination ; absente des brouillons enregistrés avant son ajout. */
  readonly libraryId?: string | null;
  readonly coverTouched: boolean;
}

export type StoredBookForm =
  | { readonly mode: "add" }
  | { readonly mode: "edit"; readonly bookId: string };

export interface BookFormSession {
  readonly form: StoredBookForm;
  readonly draft: BookFormDraft | null;
}

interface StoredBookFormSession {
  readonly version: number;
  readonly form: StoredBookForm;
  readonly draft: BookFormDraft | null;
}

export interface FormStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): FormStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    // Le stockage de session est facultatif : le formulaire reste utilisable sans lui.
    return null;
  }
}

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}:${userId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStoredBookForm(value: unknown): value is StoredBookForm {
  if (!isRecord(value)) return false;
  if (value.mode === "add") return true;
  return value.mode === "edit" && typeof value.bookId === "string" && value.bookId !== "";
}

function isBookFormDraft(value: unknown): value is BookFormDraft {
  if (!isRecord(value)) return false;
  return (
    typeof value.title === "string" &&
    typeof value.author === "string" &&
    typeof value.isbn === "string" &&
    isReadingStatus(value.status) &&
    Array.isArray(value.tags) &&
    value.tags.every((tag) => typeof tag === "string") &&
    typeof value.description === "string" &&
    (value.cover === null || typeof value.cover === "string") &&
    (value.locationId === null || typeof value.locationId === "string") &&
    (value.libraryId === undefined ||
      value.libraryId === null ||
      typeof value.libraryId === "string") &&
    typeof value.coverTouched === "boolean"
  );
}

function parseSession(raw: string): BookFormSession | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== STORAGE_VERSION) return null;
    if (!isStoredBookForm(parsed.form)) return null;
    if (parsed.draft !== null && !isBookFormDraft(parsed.draft)) return null;
    return { form: parsed.form, draft: parsed.draft };
  } catch {
    return null;
  }
}

/** Lit la session de formulaire du compte ; une valeur invalide ou obsolète est ignorée. */
export function loadBookFormSession(
  userId: string,
  storage: FormStorage | null = defaultStorage(),
): BookFormSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(storageKey(userId));
    return raw === null ? null : parseSession(raw);
  } catch {
    return null;
  }
}

export function saveBookFormSession(
  userId: string,
  session: BookFormSession,
  storage: FormStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  const value: StoredBookFormSession = {
    version: STORAGE_VERSION,
    form: session.form,
    draft: session.draft,
  };
  try {
    storage.setItem(storageKey(userId), JSON.stringify(value));
  } catch {
    // Quota ou stockage indisponible : la saisie reste en mémoire.
  }
}

export function clearBookFormSession(
  userId: string,
  storage: FormStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(storageKey(userId));
  } catch {
    // Rien à nettoyer si le stockage n'est pas accessible.
  }
}
