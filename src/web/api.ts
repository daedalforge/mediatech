import type { Book } from "../domain/types.js";
import type { BookMetadata, CreateBookPayload, UpdateBookPayload } from "../shared/api.js";

export type FetchLike = typeof fetch;

export class LibraryApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LibraryApiError";
  }
}

export interface LibraryApi {
  listBooks(): Promise<Book[]>;
  createBook(payload: CreateBookPayload): Promise<Book>;
  updateBook(id: string, payload: UpdateBookPayload): Promise<Book>;
  deleteBook(id: string): Promise<void>;
  searchMetadata(query: string): Promise<BookMetadata[]>;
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

function jsonRequest(method: string, payload: CreateBookPayload | UpdateBookPayload): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  };
}

const NETWORK_MESSAGE = "Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.";

export function createLibraryApi(fetchImpl: FetchLike = globalThis.fetch): LibraryApi {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetchImpl(path, init);
    } catch {
      throw new LibraryApiError(NETWORK_MESSAGE);
    }
    if (!response.ok) throw new LibraryApiError(await errorMessageFor(response));
    try {
      return (await response.json()) as T;
    } catch {
      throw new LibraryApiError("La réponse du serveur est illisible.");
    }
  }

  return {
    listBooks: () => request<Book[]>("/api/books"),
    createBook: (payload) => request<Book>("/api/books", jsonRequest("POST", payload)),
    updateBook: (id, payload) =>
      request<Book>(`/api/books/${encodeURIComponent(id)}`, jsonRequest("PATCH", payload)),
    deleteBook: async (id) => {
      let response: Response;
      try {
        response = await fetchImpl(`/api/books/${encodeURIComponent(id)}`, { method: "DELETE" });
      } catch {
        throw new LibraryApiError(NETWORK_MESSAGE);
      }
      if (!response.ok) throw new LibraryApiError(await errorMessageFor(response));
    },
    searchMetadata: (query) =>
      request<BookMetadata[]>(`/api/metadata/search?${new URLSearchParams({ q: query }).toString()}`),
  };
}

export const libraryApi = createLibraryApi();
