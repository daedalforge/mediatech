import { describe, expect, it } from "vitest";
import { composeSeriesTitle, metadataTags } from "./format.js";

describe("composeSeriesTitle", () => {
  it("préfixe le titre avec la série", () => {
    expect(composeSeriesTitle(["Le Seigneur des Anneaux"], "La Communauté de l'anneau")).toBe(
      "Le Seigneur des Anneaux : La Communauté de l'anneau",
    );
  });

  it("utilise la première série non vide", () => {
    expect(composeSeriesTitle(["", "  ", "Boruto", "Naruto"], "Tome 1")).toBe("Boruto : Tome 1");
  });

  it("ne répète pas une série déjà présente au début du titre", () => {
    expect(composeSeriesTitle(["Boruto"], "Boruto : two blue vortex. 1")).toBe(
      "Boruto : two blue vortex. 1",
    );
    expect(composeSeriesTitle(["Le Seigneur des Anneaux"], "Le Seigneur des Anneaux. Tome 1")).toBe(
      "Le Seigneur des Anneaux. Tome 1",
    );
    expect(composeSeriesTitle(["Dune"], "Dune")).toBe("Dune");
  });

  it("ne considère pas un titre qui commence par la série comme un préfixe si aucun séparateur ne suit", () => {
    expect(composeSeriesTitle(["Le Seigneur"], "Le Seigneur des anneaux")).toBe(
      "Le Seigneur : Le Seigneur des anneaux",
    );
  });

  it("laisse le titre inchangé sans série et ignore un titre vide", () => {
    expect(composeSeriesTitle([], "Titre")).toBe("Titre");
    expect(composeSeriesTitle(["Série"], "   ")).toBeNull();
    expect(composeSeriesTitle(["Série"], "")).toBeNull();
  });

  it("tronque le titre composé à la longueur maximale", () => {
    const title = composeSeriesTitle(["Série"], "a".repeat(130), 20);
    expect(title).toHaveLength(20);
    expect(title?.startsWith("Série : ")).toBe(true);
  });
});

describe("metadataTags", () => {
  it("place le type, les séries puis la collection avant les sujets", () => {
    expect(
      metadataTags({
        type: "bd",
        series: ["Boruto"],
        collection: ["Collection Poche"],
        subjects: ["Aventure", "Action"],
      }),
    ).toEqual(["bd", "boruto", "collection poche"]);
  });

  it("déduplique, normalise et garde au plus trois tags", () => {
    expect(
      metadataTags({
        series: [" Ma Série ", "ma série"],
        collection: ["Milady"],
        subjects: ["Milady", "Aventure", "Action"],
      }),
    ).toEqual(["ma série", "milady", "aventure"]);
  });

  it("ignore les tags vides ou trop longs", () => {
    expect(
      metadataTags({
        type: "",
        series: ["", "x".repeat(81), "Série"],
        collection: ["   "],
        subjects: ["y".repeat(80)],
      }),
    ).toEqual(["série", "y".repeat(80)]);
  });
});
