import type { Book, LoanView, Location, User } from "../domain/types.js";
import type {
  AssistantResponse,
  AssistantTranscriptionCapability,
  AssistantTranscriptionResponse,
  AssistantVisionCapability,
  AssistantVisionResponse,
  AuthResponse,
  BookMetadata,
  CreateBookPayload,
  CreateLibraryPayload,
  CoverMetadata,
  CoverResponse,
  CreateLoanPayload,
  CreateLocationPayload,
  InvitationForUser,
  InviteMemberPayload,
  LibraryInvitation,
  LibraryMembersResponse,
  LibraryLoansResponse,
  LibrarySummary,
  LoginPayload,
  RegisterPayload,
  UpdateBookPayload,
  UpdateLoanPayload,
  UpdateLibraryPayload,
  UpdateLocationPayload,
  ThemePreferencesPayload,
} from "../shared/api.js";
import type {
  AssistantAudioContentType,
  AssistantImageContentType,
} from "../shared/assistant.js";

export type FetchLike = typeof fetch;

export class LibraryApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "LibraryApiError";
    this.status = status;
  }
}

export interface LibraryApi {
  getCurrentUser(): Promise<User | null>;
  register(payload: RegisterPayload): Promise<User>;
  login(payload: LoginPayload): Promise<User>;
  logout(): Promise<void>;
  getThemePreferences(): Promise<ThemePreferencesPayload>;
  updateThemePreferences(preferences: ThemePreferencesPayload): Promise<ThemePreferencesPayload>;
  listLibraries(): Promise<LibrarySummary[]>;
  createLibrary(payload: CreateLibraryPayload): Promise<LibrarySummary>;
  updateLibrary(id: string, payload: UpdateLibraryPayload): Promise<LibrarySummary>;
  deleteLibrary(id: string): Promise<void>;
  setDefaultLibrary(id: string): Promise<void>;
  listLibraryMembers(libraryId: string): Promise<LibraryMembersResponse>;
  inviteMember(libraryId: string, payload: InviteMemberPayload): Promise<LibraryInvitation>;
  cancelInvitation(libraryId: string, invitationId: string): Promise<void>;
  removeMember(libraryId: string, userId: string): Promise<void>;
  leaveLibrary(libraryId: string): Promise<void>;
  listInvitations(): Promise<InvitationForUser[]>;
  acceptInvitation(invitationId: string): Promise<void>;
  declineInvitation(invitationId: string): Promise<void>;
  listBooks(libraryId: string): Promise<Book[]>;
  listLoans(libraryId: string): Promise<LibraryLoansResponse>;
  createLoan(libraryId: string, bookId: string, payload: CreateLoanPayload): Promise<LoanView>;
  updateLoan(
    libraryId: string,
    bookId: string,
    loanId: string,
    payload: UpdateLoanPayload,
  ): Promise<LoanView>;
  returnLoan(libraryId: string, bookId: string, loanId: string): Promise<LoanView>;
  deleteLoan(libraryId: string, bookId: string, loanId: string): Promise<void>;
  retrieveCover(isbn: string): Promise<CoverResponse>;
  getCoverMetadata(isbn: string): Promise<CoverMetadata | null>;
  uploadCover(libraryId: string, image: Blob): Promise<CoverResponse>;
  listLocations(libraryId: string): Promise<Location[]>;
  createLocation(libraryId: string, payload: CreateLocationPayload): Promise<Location>;
  updateLocation(libraryId: string, id: string, payload: UpdateLocationPayload): Promise<Location>;
  deleteLocation(libraryId: string, id: string): Promise<void>;
  createBook(libraryId: string, payload: CreateBookPayload): Promise<Book>;
  updateBook(libraryId: string, id: string, payload: UpdateBookPayload): Promise<Book>;
  deleteBook(libraryId: string, id: string): Promise<void>;
  searchMetadata(query: string): Promise<BookMetadata[]>;
  askAssistant(question: string): Promise<AssistantResponse>;
  getAssistantTranscription(): Promise<AssistantTranscriptionCapability>;
  transcribeAssistantAudio(
    audio: Blob,
    contentType: AssistantAudioContentType,
  ): Promise<AssistantTranscriptionResponse>;
  getAssistantVision(): Promise<AssistantVisionCapability>;
  readDescriptionPhoto(
    image: Blob,
    contentType: AssistantImageContentType,
  ): Promise<AssistantVisionResponse>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function errorMessageFor(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.error === "string" && body.error.trim() !== "") return body.error;
  } catch {
    // Réponse non JSON : on retombe sur un message générique.
  }
  return response.status >= 500 ? "Le serveur a rencontré une erreur." : "La requête a échoué.";
}

function jsonRequest(method: string, payload: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  };
}

const NETWORK_MESSAGE = "Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.";

function libraryPath(libraryId: string, suffix = ""): string {
  return `/api/libraries/${encodeURIComponent(libraryId)}${suffix}`;
}

export function createLibraryApi(fetchImpl: FetchLike = globalThis.fetch): LibraryApi {
  async function send(path: string, init?: RequestInit): Promise<Response> {
    try {
      return await fetchImpl(path, init);
    } catch {
      throw new LibraryApiError(NETWORK_MESSAGE, 0);
    }
  }

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await send(path, init);
    if (!response.ok) throw new LibraryApiError(await errorMessageFor(response), response.status);
    try {
      return (await response.json()) as T;
    } catch {
      throw new LibraryApiError("La réponse du serveur est illisible.", response.status);
    }
  }

  async function requestVoid(path: string, init?: RequestInit): Promise<void> {
    const response = await send(path, init);
    if (!response.ok) throw new LibraryApiError(await errorMessageFor(response), response.status);
  }

  async function authenticate(path: string, payload: LoginPayload | RegisterPayload): Promise<User> {
    const response = await request<AuthResponse>(path, jsonRequest("POST", payload));
    return response.user;
  }

  return {
    getCurrentUser: async () => {
      try {
        return (await request<AuthResponse>("/api/auth/me")).user;
      } catch (error) {
        if (error instanceof LibraryApiError && error.status === 401) return null;
        throw error;
      }
    },
    register: (payload) => authenticate("/api/auth/register", payload),
    login: (payload) => authenticate("/api/auth/login", payload),
    logout: () => requestVoid("/api/auth/logout", { method: "POST" }),
    getThemePreferences: () => request<ThemePreferencesPayload>("/api/preferences/theme"),
    updateThemePreferences: (preferences) =>
      request<ThemePreferencesPayload>("/api/preferences/theme", jsonRequest("PUT", preferences)),
    listLibraries: () => request<LibrarySummary[]>("/api/libraries"),
    createLibrary: (payload) =>
      request<LibrarySummary>("/api/libraries", jsonRequest("POST", payload)),
    updateLibrary: (id, payload) =>
      request<LibrarySummary>(libraryPath(id), jsonRequest("PATCH", payload)),
    deleteLibrary: (id) => requestVoid(libraryPath(id), { method: "DELETE" }),
    setDefaultLibrary: (id) => requestVoid(libraryPath(id, "/default"), { method: "PUT" }),
    listLibraryMembers: (libraryId) =>
      request<LibraryMembersResponse>(libraryPath(libraryId, "/members")),
    inviteMember: (libraryId, payload) =>
      request<LibraryInvitation>(libraryPath(libraryId, "/invitations"), jsonRequest("POST", payload)),
    cancelInvitation: (libraryId, invitationId) =>
      requestVoid(
        libraryPath(libraryId, `/invitations/${encodeURIComponent(invitationId)}`),
        { method: "DELETE" },
      ),
    removeMember: (libraryId, userId) =>
      requestVoid(libraryPath(libraryId, `/members/${encodeURIComponent(userId)}`), {
        method: "DELETE",
      }),
    leaveLibrary: (libraryId) =>
      requestVoid(libraryPath(libraryId, "/leave"), { method: "POST" }),
    listInvitations: () => request<InvitationForUser[]>("/api/invitations"),
    acceptInvitation: (invitationId) =>
      requestVoid(`/api/invitations/${encodeURIComponent(invitationId)}/accept`, { method: "POST" }),
    declineInvitation: (invitationId) =>
      requestVoid(`/api/invitations/${encodeURIComponent(invitationId)}/decline`, { method: "POST" }),
    listBooks: (libraryId) => request<Book[]>(libraryPath(libraryId, "/books")),
    listLoans: (libraryId) => request<LibraryLoansResponse>(libraryPath(libraryId, "/loans")),
    createLoan: (libraryId, bookId, payload) =>
      request<LoanView>(
        libraryPath(libraryId, `/books/${encodeURIComponent(bookId)}/loans`),
        jsonRequest("POST", payload),
      ),
    updateLoan: (libraryId, bookId, loanId, payload) =>
      request<LoanView>(
        libraryPath(
          libraryId,
          `/books/${encodeURIComponent(bookId)}/loans/${encodeURIComponent(loanId)}`,
        ),
        jsonRequest("PATCH", payload),
      ),
    returnLoan: (libraryId, bookId, loanId) =>
      request<LoanView>(
        libraryPath(
          libraryId,
          `/books/${encodeURIComponent(bookId)}/loans/${encodeURIComponent(loanId)}/return`,
        ),
        { method: "POST" },
      ),
    deleteLoan: async (libraryId, bookId, loanId) => {
      await requestVoid(
        libraryPath(
          libraryId,
          `/books/${encodeURIComponent(bookId)}/loans/${encodeURIComponent(loanId)}`,
        ),
        { method: "DELETE" },
      );
    },
    retrieveCover: (isbn) =>
      request<CoverResponse>(`/api/covers/isbn/${encodeURIComponent(isbn)}/resolve`, {
        method: "POST",
      }),
    getCoverMetadata: async (isbn) => {
      try {
        return await request<CoverMetadata>(
          `/api/covers/isbn/${encodeURIComponent(isbn)}/meta`,
        );
      } catch (error) {
        if (error instanceof LibraryApiError && error.status === 404) return null;
        throw error;
      }
    },
    uploadCover: (libraryId, image) =>
      request<CoverResponse>(libraryPath(libraryId, "/covers"), {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: image,
      }),
    listLocations: (libraryId) => request<Location[]>(libraryPath(libraryId, "/locations")),
    createLocation: (libraryId, payload) =>
      request<Location>(libraryPath(libraryId, "/locations"), jsonRequest("POST", payload)),
    updateLocation: (libraryId, id, payload) =>
      request<Location>(
        libraryPath(libraryId, `/locations/${encodeURIComponent(id)}`),
        jsonRequest("PATCH", payload),
      ),
    deleteLocation: (libraryId, id) =>
      requestVoid(libraryPath(libraryId, `/locations/${encodeURIComponent(id)}`), {
        method: "DELETE",
      }),
    createBook: (libraryId, payload) =>
      request<Book>(libraryPath(libraryId, "/books"), jsonRequest("POST", payload)),
    updateBook: (libraryId, id, payload) =>
      request<Book>(
        libraryPath(libraryId, `/books/${encodeURIComponent(id)}`),
        jsonRequest("PATCH", payload),
      ),
    deleteBook: async (libraryId, id) => {
      await requestVoid(
        libraryPath(libraryId, `/books/${encodeURIComponent(id)}`),
        { method: "DELETE" },
      );
    },
    searchMetadata: (query) =>
      request<BookMetadata[]>(`/api/metadata/search?${new URLSearchParams({ q: query }).toString()}`),
    askAssistant: (question) =>
      request<AssistantResponse>("/api/assistant", jsonRequest("POST", { question })),
    getAssistantTranscription: () =>
      request<AssistantTranscriptionCapability>("/api/assistant/transcription"),
    transcribeAssistantAudio: (audio, contentType) =>
      request<AssistantTranscriptionResponse>("/api/assistant/transcription", {
        method: "POST",
        headers: { "content-type": contentType },
        body: audio,
      }),
    getAssistantVision: () => request<AssistantVisionCapability>("/api/assistant/vision"),
    readDescriptionPhoto: (image, contentType) =>
      request<AssistantVisionResponse>("/api/assistant/vision", {
        method: "POST",
        headers: { "content-type": contentType },
        body: image,
      }),
  };
}

export const libraryApi = createLibraryApi();
