import { describe, expect, it } from "vitest";
import type { BookMetadata } from "../shared/api.js";
import {
  missingInfoMessage,
  missingInfoStateForBook,
  planMissingInfo,
  selectMissingMetadata,
  type MissingInfoState,
} from "./missing-info.js";

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: "La Peste",
    author: "Albert Camus",
    isbn: "9782070368228",
    description: "Un roman.",
    tags: ["roman"],
    cover: null,
    ...overrides,
  };
}

function state(overrides: Partial<MissingInfoState> = {}): MissingInfoState {
  return {
    isbn: "",
    title: "La Peste",
    author: "",
    tags: [],
    description: "",
    hasCover: true,
    ...overrides,
  };
}

describe("planMissingInfo", () => {
  it("utilise l'ISBN valide et signale tous les champs vides", () => {
    const plan = planMissingInfo(
      state({ isbn: "978-2-07-036822-8", author: "", hasCover: false }),
    );
    expect(plan).toMatchObject({
      needsAuthor: true,
      needsDescription: true,
      needsTags: true,
      needsCover: true,
      searchCover: true,
      needsMetadata: true,
      metadataQuery: "9782070368228",
      hasMissing: true,
      canSearch: true,
    });
  });

  it("retombe sur le titre et l'auteur sans ISBN et ne cherche pas de couverture", () => {
    const plan = planMissingInfo(
      state({ title: "La Peste", author: "Albert Camus", hasCover: false }),
    );
    expect(plan.metadataQuery).toBe("La Peste Albert Camus");
    expect(plan.needsMetadata).toBe(true);
    expect(plan.needsCover).toBe(true);
    expect(plan.searchCover).toBe(false);
    expect(plan.canSearch).toBe(true);
  });

  it("ne peut rien chercher sans information et quand tout est renseigné", () => {
    const empty = planMissingInfo(state({ title: "", hasCover: false }));
    expect(empty.hasMissing).toBe(true);
    expect(empty.canSearch).toBe(false);

    const complete = planMissingInfo(
      state({
        isbn: "9782070368228",
        author: "Albert Camus",
        tags: ["roman"],
        description: "Un roman.",
        hasCover: true,
      }),
    );
    expect(complete).toMatchObject({
      needsAuthor: false,
      needsDescription: false,
      needsTags: false,
      needsCover: false,
      hasMissing: false,
      canSearch: false,
      metadataQuery: null,
    });
  });

  it("ne cherche la couverture par ISBN que lorsqu'elle manque", () => {
    const plan = planMissingInfo(
      state({
        isbn: "9782070368228",
        author: "Albert Camus",
        tags: ["roman"],
        description: "Un roman.",
        hasCover: true,
      }),
    );
    expect(plan.needsCover).toBe(false);
    expect(plan.searchCover).toBe(false);
  });
});

describe("selectMissingMetadata", () => {
  it("remplit seulement les champs vides sans écraser la saisie", () => {
    const patch = selectMissingMetadata([metadata()], {
      isbn: "9782070368228",
      title: "La Peste",
      author: "Auteur saisi",
      tags: [],
      description: "",
      hasCover: false,
    });
    expect(patch).toMatchObject({
      description: "Un roman.",
      tags: ["roman"],
      filled: ["description", "tags"],
    });
    expect("author" in patch).toBe(false);
  });

  it("retrouve auteur, description et tags selon les ISBN", () => {
    const patch = selectMissingMetadata(
      [
        metadata({
          isbn: "9782070368229",
          author: "Autre auteur",
          description: "Autre résumé.",
          tags: ["autre"],
        }),
        metadata({ isbn: "9782070368228" }),
      ],
      {
        isbn: "978-2-07-036822-8",
        title: "",
        author: "",
        tags: [],
        description: "",
        hasCover: true,
      },
    );
    expect(patch).toMatchObject({
      author: "Albert Camus",
      description: "Un roman.",
      tags: ["roman"],
      filled: ["author", "description", "tags"],
    });
  });

  it("ignore les résultats vides et ne renvoie rien sans information", () => {
    expect(
      selectMissingMetadata([metadata({ description: null, tags: [], author: "" })], state()),
    ).toEqual({ filled: [] });
    expect(selectMissingMetadata([], state({ author: "Albert Camus" }))).toEqual({
      filled: [],
    });
  });

  it("normalise les tags récupérés et les limite au maximum autorisé", () => {
    const tags = Array.from({ length: 35 }, (_, index) => `Tag ${index}`);
    const patch = selectMissingMetadata([metadata({ tags })], state());
    expect(patch.tags).toHaveLength(30);
    expect(patch.tags?.[0]).toBe("tag 0");
    expect(patch.filled).toContain("tags");
  });
});

describe("missingInfoStateForBook", () => {
  it("convertit les champs absents du livre en valeurs vides", () => {
    expect(
      missingInfoStateForBook({
        title: "La Peste",
        author: "",
        isbn: null,
        tags: [],
        description: null,
        cover: null,
      }),
    ).toEqual({
      isbn: "",
      title: "La Peste",
      author: "",
      tags: [],
      description: "",
      hasCover: false,
    });
  });
});

describe("missingInfoMessage", () => {
  it("annonce les informations récupérées et les échecs partiels", () => {
    expect(missingInfoMessage(["description", "tags"], [])).toEqual({
      text: "Informations manquantes récupérées : description, tags.",
      error: false,
    });
    expect(
      missingInfoMessage(["couverture"], ["La recherche de métadonnées est indisponible"]),
    ).toEqual({
      text: "Information manquante récupérée : couverture. La recherche de métadonnées est indisponible.",
      error: true,
    });
  });

  it("formate un échec complet ou une absence de résultat", () => {
    expect(missingInfoMessage([], ["couverture introuvable"])).toEqual({
      text: "Couverture introuvable.",
      error: true,
    });
    expect(missingInfoMessage([], [])).toEqual({
      text: "Aucune information manquante trouvée.",
      error: false,
    });
  });
});
