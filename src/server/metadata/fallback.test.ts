import { describe, expect, it, vi } from "vitest";
import type { BookMetadata } from "../../shared/api.js";
import { createIsbnFallbackMetadataProvider } from "./fallback.js";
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

function provider(search: MetadataProvider["search"]): MetadataProvider {
  return { search };
}

describe("createIsbnFallbackMetadataProvider", () => {
  it("utilise le repli pour un ISBN sans résultat Open Library", async () => {
    const primary = vi.fn(async () => [] as BookMetadata[]);
    const fallback = vi.fn(async () => [dune]);
    const composed = createIsbnFallbackMetadataProvider({ primary: provider(primary), fallback: provider(fallback) });

    await expect(composed.search("978-2-266-30730-7")).resolves.toEqual([dune]);
    expect(primary).toHaveBeenCalledWith("978-2-266-30730-7");
    expect(fallback).toHaveBeenCalledWith("978-2-266-30730-7");
  });

  it("ne sollicite pas le repli si Open Library a des résultats ou pour une recherche non-ISBN", async () => {
    const primary = vi.fn(async () => [describedDune]);
    const fallback = vi.fn(async () => [dune]);
    const composed = createIsbnFallbackMetadataProvider({ primary: provider(primary), fallback: provider(fallback) });

    await expect(composed.search("9782266307307")).resolves.toEqual([describedDune]);
    expect(fallback).not.toHaveBeenCalled();

    primary.mockResolvedValueOnce([]);
    await expect(composed.search("Dune")).resolves.toEqual([]);
    expect(fallback).not.toHaveBeenCalled();
  });

  it("complète la description manquante d'un résultat Open Library avec le repli", async () => {
    const primary = vi.fn(async () => [dune]);
    const fallback = vi.fn(async () => [{ ...dune, description: "Un désert." }]);
    const composed = createIsbnFallbackMetadataProvider({ primary: provider(primary), fallback: provider(fallback) });

    await expect(composed.search("9782266307307")).resolves.toEqual([describedDune]);
    expect(fallback).toHaveBeenCalledWith("9782266307307");
  });

  it("conserve le résultat Open Library sans résumé si le repli ne trouve rien ou échoue", async () => {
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

  it("bascule sur le repli quand Open Library échoue", async () => {
    const failure = new Error("Open Library down");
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
    const primaryFailure = new Error("Open Library down");
    const composedWithoutFallback = createIsbnFallbackMetadataProvider({
      primary: provider(async () => {
        throw primaryFailure;
      }),
      fallback: provider(async () => []),
    });
    await expect(composedWithoutFallback.search("9782266307307")).rejects.toBe(primaryFailure);

    const fallbackFailure = new Error("BnF down");
    const composedWithFallbackFailure = createIsbnFallbackMetadataProvider({
      primary: provider(async () => []),
      fallback: provider(async () => {
        throw fallbackFailure;
      }),
    });
    await expect(composedWithFallbackFailure.search("9782266307307")).rejects.toBe(fallbackFailure);
  });
});
