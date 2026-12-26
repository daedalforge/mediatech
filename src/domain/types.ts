/**
 * Types du domaine métier de Mediatech — carnet de lecture.
 * Règles et vocabulaire : docs/BUSINESS.md.
 */

export const BOOK_TYPES = ["novel", "comic", "manga", "essay", "other"] as const;
export type BookType = (typeof BOOK_TYPES)[number];

export const BOOK_TYPE_LABELS: Record<BookType, string> = {
  novel: "Roman",
  comic: "BD",
  manga: "Manga",
  essay: "Essai",
  other: "Autre",
};

export const READING_STATUSES = ["to-read", "reading", "read"] as const;
export type ReadingStatus = (typeof READING_STATUSES)[number];

export const READING_STATUS_LABELS: Record<ReadingStatus, string> = {
  "to-read": "À lire",
  reading: "En cours",
  read: "Lu",
};

/** Compte local : l'email est unique et normalisé en minuscules. */
export interface User {
  id: string;
  displayName: string;
  email: string;
  /** Date de création du compte (horodatage ISO 8601). */
  createdAt: string;
}

/** Rôle d'un utilisateur dans une bibliothèque. */
export const LIBRARY_ROLES = ["owner", "member"] as const;
export type LibraryRole = (typeof LIBRARY_ROLES)[number];

export const LIBRARY_ROLE_LABELS: Record<LibraryRole, string> = {
  owner: "Propriétaire",
  member: "Membre",
};

/** Bibliothèque : un propriétaire et des membres invités. */
export interface Library {
  id: string;
  ownerId: string;
  name: string;
  /** Date de création (horodatage ISO 8601). */
  createdAt: string;
}

/** Niveau d'un emplacement physique. */
export const LOCATION_LEVELS = ["building", "room", "shelf"] as const;
export type LocationLevel = (typeof LOCATION_LEVELS)[number];

export const LOCATION_LEVEL_LABELS: Record<LocationLevel, string> = {
  building: "Bâtiment",
  room: "Salle",
  shelf: "Étagère",
};

/** Emplacement physique d'une bibliothèque. */
export interface Location {
  id: string;
  libraryId: string;
  /** Emplacement parent, ou `null` pour un bâtiment. */
  parentId: string | null;
  level: LocationLevel;
  name: string;
  /** Date de création (horodatage ISO 8601). */
  createdAt: string;
}

/** Note de 1 à 5 étoiles. */
export type Rating = 1 | 2 | 3 | 4 | 5;

/** Données nécessaires à la création d'un livre (les dates sont calculées par le domaine). */
export interface NewBook {
  id: string;
  libraryId: string;
  title: string;
  author?: string | undefined;
  isbn?: string | null | undefined;
  type: BookType;
  status?: ReadingStatus | undefined;
  rating?: Rating | null | undefined;
  review?: string | null | undefined;
  description?: string | null | undefined;
  tags?: readonly string[] | undefined;
  cover?: string | null | undefined;
  locationId?: string | null | undefined;
}

/** Modification partielle d'un livre existant. */
export interface BookPatch {
  title?: string | undefined;
  author?: string | undefined;
  isbn?: string | null | undefined;
  type?: BookType | undefined;
  status?: ReadingStatus | undefined;
  rating?: Rating | null | undefined;
  review?: string | null | undefined;
  description?: string | null | undefined;
  tags?: readonly string[] | undefined;
  cover?: string | null | undefined;
  locationId?: string | null | undefined;
}

/** Entrée du carnet de lecture. */
export interface Book {
  id: string;
  /** Bibliothèque à laquelle le livre appartient. */
  libraryId: string;
  title: string;
  /** Auteur ou autrice ; chaîne vide si non renseigné. */
  author: string;
  /** ISBN-10 ou ISBN-13 ; non normalisé. */
  isbn: string | null;
  type: BookType;
  status: ReadingStatus;
  rating: Rating | null;
  /** Avis personnel, sans mise en forme. */
  review: string | null;
  /** Description ou résumé libre. */
  description: string | null;
  /** Tags libres normalisés (minuscules, sans doublons). */
  tags: readonly string[];
  /** Référence de la couverture (URL, chemin ou data URI). */
  cover: string | null;
  /** Emplacement physique du livre, ou `null` s'il est non rangé. */
  locationId: string | null;
  /** Date d'ajout au carnet (AAAA-MM-JJ). */
  addedOn: string;
  /** Date de début de la lecture en cours (AAAA-MM-JJ). */
  startedOn: string | null;
  /** Date de fin de la dernière lecture (AAAA-MM-JJ). */
  finishedOn: string | null;
}
