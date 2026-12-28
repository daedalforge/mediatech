import { describe, expect, it } from "vitest";
import type { Book } from "../domain/types.js";
import {
  filterSuggestions,
  foldSuggestionText,
  formSuggestions,
  hasExactSuggestion,
  tagSuggestions,
} from "./form-suggestions.js";

function book(overrides: Partial<Book> & { readonly id: string; readonly title: string }): Book {
  return {
    libraryId: "l1",
    author: "",
    isbn: null,
    status: "to-read",
    rating: null,
    review: null,
    description: null,
    tags: [],
    cover: null,
    locationId: null,
    addedOn: "2026-01-01",
    startedOn: null,
    finishedOn: null,
    ...overrides,
  };
}

describe("formSuggestions", () => {
  it("déduplique les valeurs sans tenir compte de la casse, des accents et de la ponctuation", () => {
    const suggestions = formSuggestions([
      book({ id: "a", title: "L'Étranger", author: "Albert Camus", isbn: "978-2070360024", tags: ["classique", "philosophie"] }),
      book({ id: "b", title: "l etranger", author: "albert camus", isbn: "9782070360024", tags: ["Classique", "essai"] }),
      book({ id: "c", title: "Dune", isbn: null, tags: [] }),
    ]);

    expect(suggestions.titles).toEqual(["Dune", "L'Étranger"]);
    expect(suggestions.authors).toEqual(["Albert Camus"]);
    expect(suggestions.isbns).toEqual(["978-2070360024"]);
    expect(suggestions.tags).toEqual(["classique", "essai", "philosophie"]);
  });

  it("ignore les valeurs vides", () => {
    const suggestions = formSuggestions([
      book({ id: "a", title: "Dune", author: "  ", isbn: "  ", tags: [] }),
    ]);
    expect(suggestions).toEqual({
      titles: ["Dune"],
      authors: [],
      isbns: [],
      tags: [],
    });
  });
});

describe("tagSuggestions", () => {
  it("réunit les tags de toutes les bibliothèques sans doublon", () => {
    const tags = tagSuggestions([
      book({ id: "a", title: "Dune", libraryId: "l1", tags: ["classique", "science-fiction"] }),
      book({ id: "b", title: "Le Hobbit", libraryId: "l2", tags: ["fantasy", "Classique"] }),
    ]);

    expect(tags).toEqual(["classique", "fantasy", "science-fiction"]);
  });

  it("ignore les livres sans tags", () => {
    expect(
      tagSuggestions([book({ id: "a", title: "Dune", libraryId: "l1", tags: [] })]),
    ).toEqual([]);
  });
});

describe("filterSuggestions", () => {
  const values = ["Albert Camus", "Frank Herbert", "L'Étranger", "1984"];

  it("renvoie toutes les valeurs pour une saisie vide", () => {
    expect(filterSuggestions(values, "  ")).toEqual(values);
  });

  it("filtre par inclusion sans tenir compte des accents ni de la ponctuation", () => {
    expect(filterSuggestions(values, "etr")).toEqual(["L'Étranger"]);
    expect(filterSuggestions(values, "CAM")).toEqual(["Albert Camus"]);
    expect(filterSuggestions(values, "19")).toEqual(["1984"]);
    expect(filterSuggestions(values, "introuvable")).toEqual([]);
  });

  it("reconnaît une correspondance exacte", () => {
    expect(hasExactSuggestion(values, "l'etranger")).toBe(true);
    expect(hasExactSuggestion(values, "etranger")).toBe(false);
    expect(hasExactSuggestion(values, "")).toBe(false);
  });

  it("normalise aussi les ligatures", () => {
    expect(foldSuggestionText("Cœur")).toBe("coeur");
    expect(foldSuggestionText("Æther")).toBe("aether");
  });
});
