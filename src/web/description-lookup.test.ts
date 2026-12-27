import { describe, expect, it } from "vitest";
import type { BookMetadata } from "../shared/api.js";
import { descriptionQuery, selectDescription } from "./description-lookup.js";

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: "La Peste",
    author: "Albert Camus",
    isbn: "9782070368228",
    description: "Un roman.",
    tags: [],
    cover: null,
    ...overrides,
  };
}

describe("descriptionQuery", () => {
  it("privilégie un ISBN valide, normalisé, sur le titre et l'auteur", () => {
    expect(
      descriptionQuery({ isbn: "978-2-07-036822-8", title: "La Peste", author: "Camus" }),
    ).toBe("9782070368228");
  });

  it("retombe sur le titre et l'auteur quand l'ISBN est absent ou invalide", () => {
    expect(descriptionQuery({ isbn: "", title: "La Peste", author: "Camus" })).toBe(
      "La Peste Camus",
    );
    expect(descriptionQuery({ isbn: "123", title: "La Peste", author: "" })).toBe("La Peste");
  });

  it("accepte un titre ou un auteur seul et retourne null sans information", () => {
    expect(descriptionQuery({ isbn: "", title: "", author: "Albert Camus" })).toBe("Albert Camus");
    expect(descriptionQuery({ isbn: "", title: "  ", author: "" })).toBeNull();
  });
});

describe("selectDescription", () => {
  it("ignore les résultats sans résumé", () => {
    expect(
      selectDescription(
        [metadata({ description: null }), metadata({ description: "Le bon résumé." })],
        "9782070368228",
      ),
    ).toBe("Le bon résumé.");
  });

  it("priorise le résultat qui porte l'ISBN demandé", () => {
    expect(
      selectDescription(
        [
          metadata({ isbn: "9782070368229", description: "Autre édition." }),
          metadata({ isbn: "9782070368228", description: "Bonne édition." }),
        ],
        "978-2-07-036822-8",
      ),
    ).toBe("Bonne édition.");
  });

  it("retourne le premier résumé sans ISBN et ignore un texte vide", () => {
    expect(
      selectDescription(
        [metadata({ description: "  " }), metadata({ description: "  Un roman.  " })],
        null,
      ),
    ).toBe("Un roman.");
  });

  it("retourne null quand aucun résultat n'a de résumé", () => {
    expect(selectDescription([metadata({ description: null })], "9782070368228")).toBeNull();
    expect(selectDescription([], null)).toBeNull();
  });
});
