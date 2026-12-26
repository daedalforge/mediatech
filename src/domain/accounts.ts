import type { Library, LibraryRole, User } from "./types.js";

export const DEFAULT_LIBRARY_NAME = "Mon carnet";
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 200;
export const MAX_DISPLAY_NAME_LENGTH = 80;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_LIBRARY_NAME_LENGTH = 80;

/** Normalise un email : espaces retirés, casse ignorée. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Nettoie un nom d'affichage : NFC, espaces réduits. */
export function normalizeDisplayName(displayName: string): string {
  return displayName.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Nettoie un nom de bibliothèque : NFC, espaces réduits. */
export function normalizeLibraryName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Deux bibliothèques d'un même utilisateur ne peuvent pas porter le même nom, à la casse près. */
export function sameLibraryName(first: string, second: string): boolean {
  return (
    normalizeLibraryName(first).toLocaleLowerCase("fr") ===
    normalizeLibraryName(second).toLocaleLowerCase("fr")
  );
}

/** Seul le propriétaire peut renommer, supprimer ou gérer les membres d'une bibliothèque. */
export function canManageLibrary(role: LibraryRole): boolean {
  return role === "owner";
}

export interface NewUser {
  id: string;
  email: string;
  displayName: string;
}

/** Crée un utilisateur public (sans secret) en normalisant email et nom. */
export function createUser(input: NewUser, createdAt: string): User {
  return {
    id: input.id,
    email: normalizeEmail(input.email),
    displayName: normalizeDisplayName(input.displayName),
    createdAt,
  };
}

export interface NewLibrary {
  id: string;
  ownerId: string;
  name: string;
}

/** Crée une bibliothèque rattachée à son propriétaire. */
export function createLibrary(input: NewLibrary, createdAt: string): Library {
  return {
    id: input.id,
    ownerId: input.ownerId,
    name: normalizeLibraryName(input.name),
    createdAt,
  };
}

/** Renomme une bibliothèque en normalisant le nom fourni. */
export function renameLibrary(library: Library, name: string): Library {
  const normalized = normalizeLibraryName(name);
  return library.name === normalized ? library : { ...library, name: normalized };
}

export interface DefaultLibraryCandidate {
  readonly id: string;
  readonly isDefault: boolean;
}

/**
 * Choisit la bibliothèque à ouvrir : celle désignée par défaut, sinon la première
 * accessible. La préférence déjà résolue par le serveur prime sur l'ordre de la liste.
 */
export function pickDefaultLibraryId(
  libraries: readonly DefaultLibraryCandidate[],
): string | null {
  return libraries.find((library) => library.isDefault)?.id ?? libraries[0]?.id ?? null;
}
