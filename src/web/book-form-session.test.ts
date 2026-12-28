import { describe, expect, it } from "vitest";
import {
  clearBookFormSession,
  loadBookFormSession,
  saveBookFormSession,
  type BookFormDraft,
  type FormStorage,
} from "./book-form-session.js";

function memoryStorage(): FormStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

function recordStorage(raw: string | null): FormStorage {
  return {
    getItem: () => raw,
    setItem: () => undefined,
    removeItem: () => undefined,
  };
}

const DRAFT: BookFormDraft = {
  title: "Le Hobbit",
  author: "J. R. R. Tolkien",
  isbn: "9782253067377",
  status: "reading",
  tags: ["roman"],
  description: "Un voyage.",
  cover: null,
  locationId: null,
  libraryId: "l1",
  coverTouched: false,
};

describe("session du formulaire de livre", () => {
  it("enregistre et relit le formulaire et son brouillon par compte", () => {
    const storage = memoryStorage();
    saveBookFormSession(
      "u1",
      { form: { mode: "edit", bookId: "b1" }, draft: DRAFT },
      storage,
    );
    expect(loadBookFormSession("u1", storage)).toEqual({
      form: { mode: "edit", bookId: "b1" },
      draft: DRAFT,
    });
    expect(loadBookFormSession("u2", storage)).toBeNull();
  });

  it("nettoie la session sans toucher aux autres comptes", () => {
    const storage = memoryStorage();
    saveBookFormSession("u1", { form: { mode: "add" }, draft: null }, storage);
    saveBookFormSession("u2", { form: { mode: "add" }, draft: null }, storage);
    clearBookFormSession("u1", storage);
    expect(loadBookFormSession("u1", storage)).toBeNull();
    expect(loadBookFormSession("u2", storage)).not.toBeNull();
  });

  it("ignore une session absente, corrompue ou d'une version inconnue", () => {
    expect(loadBookFormSession("u1", recordStorage(null))).toBeNull();
    expect(loadBookFormSession("u1", recordStorage("pas du json"))).toBeNull();
    expect(loadBookFormSession("u1", recordStorage(JSON.stringify({ form: "add" })))).toBeNull();
    expect(
      loadBookFormSession(
        "u1",
        recordStorage(JSON.stringify({ version: 99, form: { mode: "add" }, draft: null })),
      ),
    ).toBeNull();
    expect(
      loadBookFormSession(
        "u1",
        recordStorage(
          JSON.stringify({
            version: 1,
            form: { mode: "edit" },
            draft: null,
          }),
        ),
      ),
    ).toBeNull();
  });

  it("ignore un brouillon dont les champs sont invalides", () => {
    expect(
      loadBookFormSession(
        "u1",
        recordStorage(
          JSON.stringify({
            version: 1,
            form: { mode: "add" },
            draft: { ...DRAFT, status: "inconnu" },
          }),
        ),
      ),
    ).toBeNull();
    expect(
      loadBookFormSession(
        "u1",
        recordStorage(
          JSON.stringify({
            version: 1,
            form: { mode: "add" },
            draft: { ...DRAFT, tags: [1] },
          }),
        ),
      ),
    ).toBeNull();
  });

  it("accepte un mode ajout sans brouillon", () => {
    expect(
      loadBookFormSession(
        "u1",
        recordStorage(JSON.stringify({ version: 1, form: { mode: "add" }, draft: null })),
      ),
    ).toEqual({ form: { mode: "add" }, draft: null });
  });
});
