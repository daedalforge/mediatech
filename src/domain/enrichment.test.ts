import { describe, expect, it } from "vitest";
import {
  MAX_BOOK_TAGS,
  planBookEnrichment,
  type BookEnrichmentSource,
  type EnrichableBook,
} from "./enrichment.js";

const BOOK: EnrichableBook = {
  id: "b1",
  author: "",
  isbn: "9782070360420",
  description: null,
  tags: [],
  cover: null,
};

const SOURCE: BookEnrichmentSource = {
  author: " Albert Camus ",
  description: " Une épidémie à Oran. ",
  tags: [" Roman ", "classique", "roman"],
  cover: "/api/covers/isbn/9782070360420",
};

describe("planBookEnrichment", () => {
  it("complète tous les champs vides à partir des métadonnées", () => {
    expect(planBookEnrichment(BOOK, SOURCE)).toEqual({
      author: "Albert Camus",
      description: "Une épidémie à Oran.",
      tags: ["roman", "classique"],
      cover: "/api/covers/isbn/9782070360420",
    });
  });

  it("ne réécrit jamais un champ déjà renseigné", () => {
    const complete: EnrichableBook = {
      ...BOOK,
      author: "Auteur saisi",
      description: "Résumé saisi",
      cover: "/api/covers/uploads/1",
    };
    expect(planBookEnrichment(complete, SOURCE)).toEqual({
      tags: ["roman", "classique"],
    });
  });

  it("ajoute les tags récupérés aux tags existants sans doublon et dans la limite autorisée", () => {
    const existing = Array.from({ length: MAX_BOOK_TAGS - 2 }, (_, index) => `tag-${index}`);
    const book: EnrichableBook = {
      ...BOOK,
      author: "Auteur",
      description: "Résumé",
      cover: "/api/covers/uploads/1",
      tags: [...existing, "Classique"],
    };
    const patch = planBookEnrichment(book, {
      author: "",
      description: null,
      tags: ["classique", "nouveau", "encore-un"],
      cover: null,
    });
    expect(patch?.tags).toHaveLength(MAX_BOOK_TAGS);
    expect(patch?.tags?.at(-1)).toBe("nouveau");
    expect(patch?.tags).not.toContain("encore-un");
  });

  it("ignore les valeurs fournisseur vides et retourne null quand rien ne change", () => {
    expect(
      planBookEnrichment(BOOK, { author: "  ", description: "  ", tags: [], cover: "  " }),
    ).toBeNull();
    expect(
      planBookEnrichment(
        { ...BOOK, author: "Auteur", description: "Résumé", cover: "/api/covers/uploads/1" },
        SOURCE,
      ),
    ).toEqual({ tags: ["roman", "classique"] });
  });

  it("accepte les champs d'un livre complets sans rien modifier", () => {
    const complete: EnrichableBook = {
      ...BOOK,
      author: "Albert Camus",
      description: "Une épidémie à Oran.",
      tags: ["roman", "classique"],
      cover: "/api/covers/isbn/9782070360420",
    };
    expect(planBookEnrichment(complete, SOURCE)).toBeNull();
  });
});
