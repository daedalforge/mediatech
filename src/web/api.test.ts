import { describe, expect, it } from "vitest";
import type { Book } from "../domain/types.js";
import { createLibraryApi, LibraryApiError, type FetchLike } from "./api.js";

function responseJson(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

const book: Book = {
  id: "b1",
  title: "Dune",
  author: "Frank Herbert",
  isbn: null,
  type: "novel",
  status: "to-read",
  rating: null,
  review: null,
  description: null,
  tags: [],
  cover: null,
  addedOn: "2026-12-25",
  startedOn: null,
  finishedOn: null,
};

describe("createLibraryApi", () => {
  it("liste les livres", async () => {
    const calls: Array<{ path: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = async (input, init) => {
      calls.push({ path: String(input), init });
      return responseJson([book]);
    };
    const api = createLibraryApi(fetchMock);
    expect(await api.listBooks()).toEqual([book]);
    expect(calls[0]?.path).toBe("/api/books");
    expect(calls[0]?.init).toBeUndefined();
  });

  it("crée, modifie et supprime un livre", async () => {
    const calls: Array<{ path: string; method: string; body?: string | undefined }> = [];
    const fetchMock: FetchLike = async (input, init) => {
      calls.push({
        path: String(input),
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return responseJson(book, init?.method === "POST" ? 201 : 200);
    };
    const api = createLibraryApi(fetchMock);
    await api.createBook({ title: "Dune" });
    await api.updateBook("b1", { rating: 5 });
    await api.deleteBook("b1");

    expect(calls[0]).toMatchObject({ path: "/api/books", method: "POST" });
    expect(calls[0]?.body).toBe(JSON.stringify({ title: "Dune" }));
    expect(calls[1]).toMatchObject({ path: "/api/books/b1", method: "PATCH" });
    expect(calls[1]?.body).toBe(JSON.stringify({ rating: 5 }));
    expect(calls[2]).toMatchObject({ path: "/api/books/b1", method: "DELETE" });
  });

  it("encode la recherche de métadonnées", async () => {
    let calledUrl = "";
    const fetchMock: FetchLike = async (input) => {
      calledUrl = String(input);
      return responseJson([]);
    };
    const api = createLibraryApi(fetchMock);
    await api.searchMetadata("La Peste & Camus");
    expect(calledUrl).toBe("/api/metadata/search?q=La+Peste+%26+Camus");
  });

  it("remonte le message d'erreur du serveur", async () => {
    const fetchMock: FetchLike = async () => responseJson({ error: "Le titre est obligatoire." }, 400);
    const api = createLibraryApi(fetchMock);
    await expect(api.createBook({ title: "" })).rejects.toMatchObject({
      name: "LibraryApiError",
      message: "Le titre est obligatoire.",
    });
  });

  it("gère les erreurs réseau et les réponses illisibles", async () => {
    const offline = createLibraryApi(async () => {
      throw new TypeError("offline");
    });
    await expect(offline.listBooks()).rejects.toBeInstanceOf(LibraryApiError);

    const invalid = createLibraryApi(async () => new Response("pas du json", { status: 200 }));
    await expect(invalid.listBooks()).rejects.toThrow(/illisible/);

    const serverError = createLibraryApi(async () => new Response("boom", { status: 500 }));
    await expect(serverError.listBooks()).rejects.toThrow(/serveur/);
  });
});
