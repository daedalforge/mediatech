import { describe, expect, it, vi } from "vitest";
import type { BookMetadata } from "../../shared/api.js";
import {
  createIsbnFallbackMetadataProvider,
  createTextFallbackMetadataProvider,
} from "./fallback.js";
import type { MetadataProvider } from "./provider.js";

const dune: BookMetadata = {
  title: "Dune",
  author: "Frank Herbert",
  isbn: "9782266307307",
  description: null,
  tags: [],
  cover: null,
};

const describedDune: BookMetadata = { ...dune, description: "Un désert." };
const completeDune: BookMetadata = { ...describedDune, tags: ["science-fiction"] };

function provider(search: MetadataProvider["search"]): MetadataProvider {
  return { search };
}

describe("createIsbnFallbackMetadataProvider", () => {
  it("utilise le repli pour un ISBN sans résultat du fournisseur principal", async () => {
    const primary = vi.fn(async () => [] as BookMetadata[]);
    const fallback = vi.fn(async () => [dune]);
    const composed = createIsbnFallbackMetadataProvider({ primary: provider(primary), fallback: provider(fallback) });

    await expect(composed.search("978-2-266-30730-7")).resolves.toEqual([dune]);
    expect(primary).toHaveBeenCalledWith("978-2-266-30730-7");
    expect(fallback).toHaveBeenCalledWith("978-2-266-30730-7");
  });

  it("ne sollicite pas le repli si le fournisseur principal a des résultats ou pour une recherche non-ISBN", async () => {
    const primary = vi.fn(async () => [completeDune]);
    const fallback = vi.fn(async () => [dune]);
    const composed = createIsbnFallbackMetadataProvider({ primary: provider(primary), fallback: provider(fallback) });

    await expect(composed.search("9782266307307")).resolves.toEqual([completeDune]);
    expect(fallback).not.toHaveBeenCalled();

    primary.mockResolvedValueOnce([]);
    await expect(composed.search("Dune")).resolves.toEqual([]);
    expect(fallback).not.toHaveBeenCalled();
  });

  it("utilise le fournisseur texte dédié pour les recherches titre/auteur", async () => {
    const primary = vi.fn(async () => [] as BookMetadata[]);
    const fallback = vi.fn(async () => [] as BookMetadata[]);
    const text = vi.fn(async () => [describedDune]);
    const composed = createIsbnFallbackMetadataProvider({
      primary: provider(primary),
      fallback: provider(fallback),
      text: provider(text),
    });

    await expect(composed.search("Dune")).resolves.toEqual([describedDune]);
    expect(text).toHaveBeenCalledWith("Dune");
    expect(primary).not.toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();
  });

  it("garde les champs du fournisseur principal et complète la description avec le repli", async () => {
    const primaryResult: BookMetadata = { ...dune, title: "Naruto. 2", tags: ["bd"] };
    const primary = vi.fn(async () => [primaryResult]);
    const fallback = vi.fn(async () => [
      { ...dune, title: "Naruto 02", tags: ["manga"], description: "Un désert." },
    ]);
    const composed = createIsbnFallbackMetadataProvider({ primary: provider(primary), fallback: provider(fallback) });

    await expect(composed.search("9782266307307")).resolves.toEqual([
      { ...primaryResult, description: "Un désert." },
    ]);
    expect(fallback).toHaveBeenCalledWith("9782266307307");
  });

  it("complète l'auteur et les tags manquants avec le repli sans écraser les autres champs", async () => {
    const primaryResult: BookMetadata = {
      ...dune,
      title: "Naruto. 2",
      author: "",
      description: "Résumé BnF.",
      tags: [],
    };
    const primary = vi.fn(async () => [primaryResult]);
    const fallback = vi.fn(async () => [
      {
        ...dune,
        title: "Naruto 02",
        author: "Masashi Kishimoto",
        description: "Résumé Open Library.",
        tags: ["manga"],
      },
    ]);
    const composed = createIsbnFallbackMetadataProvider({ primary: provider(primary), fallback: provider(fallback) });

    await expect(composed.search("9782266307307")).resolves.toEqual([
      { ...primaryResult, author: "Masashi Kishimoto", tags: ["manga"] },
    ]);
    expect(fallback).toHaveBeenCalled();
  });

  it("permet de mettre la BnF en premier pour les ISBN et Open Library pour le texte", async () => {
    const bnf = vi.fn(async () => [completeDune]);
    const openLibrary = vi.fn(async () => [dune]);
    const composed = createIsbnFallbackMetadataProvider({
      primary: provider(bnf),
      fallback: provider(openLibrary),
      text: provider(openLibrary),
    });

    await expect(composed.search("9782266307307")).resolves.toEqual([completeDune]);
    expect(openLibrary).not.toHaveBeenCalled();
    await expect(composed.search("Naruto 01")).resolves.toEqual([dune]);
    expect(bnf).toHaveBeenCalledTimes(1);
    expect(openLibrary).toHaveBeenCalledWith("Naruto 01");
  });

  it("conserve le résultat du fournisseur principal sans résumé si le repli ne trouve rien ou échoue", async () => {
    const primary = vi.fn(async () => [dune]);
    const composedWithEmptyFallback = createIsbnFallbackMetadataProvider({
      primary: provider(primary),
      fallback: provider(async () => []),
    });
    await expect(composedWithEmptyFallback.search("9782266307307")).resolves.toEqual([dune]);

    const composedWithFailingFallback = createIsbnFallbackMetadataProvider({
      primary: provider(primary),
      fallback: provider(async () => {
        throw new Error("BnF down");
      }),
    });
    await expect(composedWithFailingFallback.search("9782266307307")).resolves.toEqual([dune]);
  });

  it("bascule sur le repli quand le fournisseur principal échoue", async () => {
    const failure = new Error("Fournisseur principal indisponible");
    const fallback = vi.fn(async () => [dune]);
    const composed = createIsbnFallbackMetadataProvider({
      primary: provider(async () => {
        throw failure;
      }),
      fallback: provider(fallback),
    });

    await expect(composed.search("9782266307307")).resolves.toEqual([dune]);
    expect(fallback).toHaveBeenCalled();
  });

  it("propage les erreurs quand le repli ne trouve rien ou échoue", async () => {
    const primaryFailure = new Error("Fournisseur principal indisponible");
    const composedWithoutFallback = createIsbnFallbackMetadataProvider({
      primary: provider(async () => {
        throw primaryFailure;
      }),
      fallback: provider(async () => []),
    });
    await expect(composedWithoutFallback.search("9782266307307")).rejects.toBe(primaryFailure);

    const fallbackFailure = new Error("Repli indisponible");
    const composedWithFallbackFailure = createIsbnFallbackMetadataProvider({
      primary: provider(async () => []),
      fallback: provider(async () => {
        throw fallbackFailure;
      }),
    });
    await expect(composedWithFallbackFailure.search("9782266307307")).rejects.toBe(fallbackFailure);
  });
});

describe("createTextFallbackMetadataProvider", () => {
  it("utilise le repli quand le fournisseur principal échoue ou ne trouve rien", async () => {
    const failing = vi.fn(async () => {
      throw new Error("Open Library indisponible");
    });
    const fallback = vi.fn(async () => [dune]);
    const afterFailure = createTextFallbackMetadataProvider({
      primary: provider(failing),
      fallback: provider(fallback),
    });
    await expect(afterFailure.search("Dune")).resolves.toEqual([dune]);
    expect(fallback).toHaveBeenCalledWith("Dune");

    const empty = vi.fn(async () => [] as BookMetadata[]);
    const fallbackAfterEmpty = vi.fn(async () => [dune]);
    const afterEmpty = createTextFallbackMetadataProvider({
      primary: provider(empty),
      fallback: provider(fallbackAfterEmpty),
    });
    await expect(afterEmpty.search("Dune")).resolves.toEqual([dune]);
    expect(fallbackAfterEmpty).toHaveBeenCalledWith("Dune");
  });

  it("ne sollicite pas le repli quand le principal a des résultats", async () => {
    const primary = vi.fn(async () => [completeDune]);
    const fallback = vi.fn(async () => [dune]);
    const composed = createTextFallbackMetadataProvider({
      primary: provider(primary),
      fallback: provider(fallback),
    });

    await expect(composed.search("Dune")).resolves.toEqual([completeDune]);
    expect(fallback).not.toHaveBeenCalled();
  });

  it("propage l'erreur du repli quand le principal ne trouve rien", async () => {
    const failure = new Error("BnF indisponible");
    const composed = createTextFallbackMetadataProvider({
      primary: provider(async () => []),
      fallback: provider(async () => {
        throw failure;
      }),
    });

    await expect(composed.search("Dune")).rejects.toBe(failure);
  });

  it("renvoie vide si le principal échoue mais que le repli répond quand même", async () => {
    const composed = createTextFallbackMetadataProvider({
      primary: provider(async () => {
        throw new Error("Open Library indisponible");
      }),
      fallback: provider(async () => []),
    });

    await expect(composed.search("Dune")).resolves.toEqual([]);
  });
});
