import { describe, expect, it } from "vitest";
import { createBook } from "../domain/library.js";
import {
  coverPalette,
  fold,
  formatFrDate,
  formatFrShortDate,
  monogram,
  plural,
  quote,
  statusKey,
  toErrorMessage,
} from "./format.js";

describe("format", () => {
  it("normalise les accents et les ligatures", () => {
    expect(fold("Été, cœur & œuvre")).toBe("ete, coeur & oeuvre");
  });

  it("convertit le statut vers la clé de style", () => {
    expect(statusKey("to-read")).toBe("toread");
    expect(statusKey("reading")).toBe("reading");
    expect(statusKey("read")).toBe("read");
  });

  it("formate les pluriels, les citations et les dates", () => {
    expect(plural(0, "livre", "livres")).toBe("0 livre");
    expect(plural(1, "livre", "livres")).toBe("1 livre");
    expect(plural(2, "livre", "livres")).toBe("2 livres");
    expect(quote("Dune")).toBe("«\u00A0Dune\u00A0»");
    expect(formatFrDate("2024-02-14")).toBe("14 février 2024");
    expect(formatFrShortDate("2024-02-14")).toBe("14 févr. 2024");
    expect(formatFrDate(null)).toBe("");
    expect(formatFrShortDate("pas-une-date")).toBe("");
  });

  it("extrait un monogramme en ignorant les mots vides", () => {
    expect(monogram("La Peste")).toBe("P");
    expect(monogram("L’Étranger")).toBe("É");
    expect(monogram("!!!")).toBe("·");
  });

  it("génère une palette déterministe pour chaque livre", () => {
    const book = createBook(
      { id: "b1", libraryId: "l1", title: "Dune", author: "Frank Herbert", type: "novel" },
      "2026-12-25",
    );
    const first = coverPalette(book);
    expect(coverPalette(book)).toEqual(first);
    expect(first.bg).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("extrait un message d'erreur lisible", () => {
    expect(toErrorMessage(new Error("Panne"), "Défaut")).toBe("Panne");
    expect(toErrorMessage("texte", "Défaut")).toBe("Défaut");
    expect(toErrorMessage(new Error("  "), "Défaut")).toBe("Défaut");
  });
});
