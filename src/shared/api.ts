/** Contrats JSON partagés entre l'API et l'interface. */
import type {
  Library,
  LibraryRole,
  LoanDirection,
  LoanState,
  LoanView,
  Rating,
  ReadingStatus,
  User,
} from "../domain/types.js";

/** Livre candidat renvoyé par la recherche de métadonnées. */
export interface BookMetadata {
  readonly title: string;
  readonly author: string;
  readonly isbn: string | null;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly cover: string | null;
  /** Catalogue d'où provient la notice, quand il est connu. */
  readonly source?: string | null;
}

/** Corps accepté par `POST /api/libraries/:libraryId/books`. */
export interface CreateBookPayload {
  title: string;
  author?: string;
  isbn?: string | null;
  status?: ReadingStatus;
  rating?: Rating | null;
  review?: string | null;
  description?: string | null;
  tags?: readonly string[];
  cover?: string | null;
  locationId?: string | null;
}

/** Corps accepté par `PATCH /api/libraries/:libraryId/books/:id`. */
export type UpdateBookPayload = Partial<CreateBookPayload>;

/** Corps accepté par `POST /api/libraries/:libraryId/books/:id/loans`. */
export interface CreateLoanPayload {
  direction: LoanDirection;
  counterparty: string;
  loanedOn?: string;
  dueOn?: string | null;
}

/** Corps accepté par `PATCH /api/libraries/:libraryId/books/:id/loans/:loanId`. */
export type UpdateLoanPayload = Partial<CreateLoanPayload>;

/** Réponse de `GET /api/libraries/:libraryId/loans`. */
export interface LibraryLoansResponse {
  readonly today: string;
  readonly loans: readonly LoanView[];
}

export type AssistantGeneratedBy = "model" | "local";

export interface AssistantQuestionPayload {
  readonly question: string;
}

export interface AssistantLoanSummary {
  readonly direction: LoanDirection;
  readonly counterparty: string;
  readonly dueOn: string | null;
  readonly returnedOn: string | null;
  readonly state: LoanState;
}

/** Livre cité par l'assistant, rattaché à sa bibliothèque réelle. */
export interface AssistantBookResult {
  readonly id: string;
  readonly libraryId: string;
  readonly libraryName: string;
  readonly title: string;
  readonly author: string;
  readonly status: ReadingStatus;
  readonly rating: Rating | null;
  readonly locationLabel: string | null;
  readonly loan: AssistantLoanSummary | null;
  readonly reason: string;
}

/** Notice externe citée par l'assistant : elle n'appartient pas aux bibliothèques. */
export interface AssistantExternalBookResult {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly isbn: string | null;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly cover: string | null;
  readonly source: string;
  readonly reason: string;
}

export interface AssistantScope {
  readonly libraryCount: number;
  readonly bookCount: number;
}

/** Réponse de `POST /api/assistant`. */
export interface AssistantResponse {
  readonly answer: string;
  readonly books: readonly AssistantBookResult[];
  readonly externalBooks: readonly AssistantExternalBookResult[];
  readonly generatedBy: AssistantGeneratedBy;
  readonly scope: AssistantScope;
}

/** Réponse de `GET /api/assistant/transcription`. */
export interface AssistantTranscriptionCapability {
  readonly available: boolean;
}

/** Réponse de `POST /api/assistant/transcription`. */
export interface AssistantTranscriptionResponse {
  readonly text: string;
}

/** Réponse de `GET /api/assistant/vision`. */
export interface AssistantVisionCapability {
  readonly available: boolean;
}

/** Réponse de `POST /api/assistant/vision`. */
export interface AssistantVisionResponse {
  readonly text: string;
}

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

/** Corps accepté par `POST /api/libraries/:libraryId/locations`. */
export interface CreateLocationPayload {
  name: string;
  parentId?: string | null;
}

/** Corps accepté par `PATCH /api/libraries/:libraryId/locations/:locationId`. */
export interface UpdateLocationPayload {
  name: string;
}

/** Corps accepté par `POST /api/libraries`. */
export interface CreateLibraryPayload {
  name: string;
}

/** Corps accepté par `PATCH /api/libraries/:libraryId`. */
export type UpdateLibraryPayload = CreateLibraryPayload;

/** Réponse de `POST /api/covers/isbn/:isbn/resolve`. */
export interface CoverResponse {
  readonly cover: string;
}

/** Provenance et date de récupération d'une couverture en cache. */
export interface CoverMetadata {
  readonly source: string;
  readonly fetchedAt: string;
}

/** Bibliothèque vue par l'utilisateur connecté, avec son rôle et le nom du propriétaire. */
export interface LibrarySummary extends Library {
  readonly role: LibraryRole;
  readonly ownerName: string;
  /** Vrai si l'utilisateur connecté a choisi cette bibliothèque comme bibliothèque par défaut. */
  readonly isDefault: boolean;
}

/** Membre d'une bibliothèque. */
export interface LibraryMember {
  readonly userId: string;
  readonly displayName: string;
  readonly role: LibraryRole;
  readonly joinedAt: string;
}

/** Invitation en attente, vue par le propriétaire de la bibliothèque. */
export interface LibraryInvitation {
  readonly id: string;
  readonly libraryId: string;
  readonly email: string;
  readonly createdAt: string;
}

/** Invitation en attente, vue par la personne invitée. */
export interface InvitationForUser {
  readonly id: string;
  readonly libraryId: string;
  readonly libraryName: string;
  readonly ownerName: string;
  readonly createdAt: string;
}

/** Réponse de `GET /api/libraries/:libraryId/members`. */
export interface LibraryMembersResponse {
  readonly members: readonly LibraryMember[];
  readonly invitations: readonly LibraryInvitation[];
}

/** Corps accepté par `POST /api/libraries/:libraryId/invitations`. */
export interface InviteMemberPayload {
  readonly email: string;
}

/** Bibliothèque renvoyée par l'API. */
export type LibraryResponse = LibrarySummary;

/** Forme unique des erreurs API. */
export interface ApiError {
  readonly error: string;
}

/** Thèmes intégrés et bases acceptées par les préférences de compte. */
export const THEME_BUILTIN_IDS = ["carnet", "clair", "sombre", "hiver"] as const;
export const THEME_BASE_IDS = ["clair", "sombre"] as const;
export const THEME_ACCENT_IDS = [
  "encre",
  "foret",
  "glacier",
  "baie",
  "ambre",
  "prune",
  "olive",
  "graphite",
] as const;
export type ThemeBaseId = (typeof THEME_BASE_IDS)[number];
export type ThemeAccentId = (typeof THEME_ACCENT_IDS)[number];

/** Définition d'un thème personnel, stockée avec les préférences du compte. */
export interface ThemeCustomDefinition {
  readonly id: string;
  readonly name: string;
  readonly baseId: ThemeBaseId;
  readonly accentId: ThemeAccentId;
}

/** Préférences de thème d'un compte, renvoyées par l'API. */
export interface ThemePreferencesPayload {
  readonly activeThemeId: string;
  readonly customThemes: readonly ThemeCustomDefinition[];
}

export const DEFAULT_THEME_PREFERENCES: ThemePreferencesPayload = {
  activeThemeId: "carnet",
  customThemes: [],
};
