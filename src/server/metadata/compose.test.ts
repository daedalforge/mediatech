import { describe, expect, it, vi } from "vitest";
import type { BookMetadata } from "../../shared/api.js";
import { createMetadataProviderChain } from "./compose.js";
import type { MetadataProvider } from "./provider.js";

const base: BookMetadata = {
  title: "Naruto. 3",
  author: "Masashi Kishimoto",
  isbn: "9782871294276",
  description: null,
  tags: ["bd"],
  cover: null,
};

const withDescription = (description: string): BookMetadata => ({ ...base, description });

function provider(search: MetadataProvider["search"]): MetadataProvider {
  return { search };
}

function setup(overrides: {
  readonly bnf?: MetadataProvider["search"];
  readonly openLibrary?: MetadataProvider["search"];
  readonly openLibraryRelated?: MetadataProvider["search"];
  readonly googleBooks?: MetadataProvider["search"];
}) {
  const calls: string[] = [];
  const bnf = vi.fn(
    overrides.bnf ??
      (async () => {
        calls.push("bnf");
        return [base];
      }),
  );
  const openLibrary = vi.fn(
    overrides.openLibrary ??
      (async () => {
        calls.push("openLibrary");
        return [base];
      }),
  );
  const openLibraryRelated = vi.fn(
    overrides.openLibraryRelated ??
      (async () => {
        calls.push("openLibraryRelated");
        return [withDescription("Résumé d'une autre édition.")];
      }),
  );
  const googleBooks = vi.fn(
    overrides.googleBooks ??
      (async () => {
        calls.push("googleBooks");
        return [withDescription("Résumé Google Books.")];
      }),
  );
  const metadata = createMetadataProviderChain({
    bnf: provider(bnf),
    openLibrary: provider(openLibrary),
    openLibraryRelated: provider(openLibraryRelated),
    googleBooks: provider(googleBooks),
  });
  return { metadata, bnf, openLibrary, openLibraryRelated, googleBooks };
}

describe("createMetadataProviderChain", () => {
  it("essaie la BnF, puis Open Library, puis Google Books, puis Open Library pour un ISBN", async () => {
    const { metadata, bnf, openLibrary, openLibraryRelated, googleBooks } = setup({});

    const [result] = await metadata.search("9782871294276");

    expect(result?.description).toBe("Résumé Google Books.");
    expect(bnf).toHaveBeenCalledTimes(1);
    expect(openLibrary).toHaveBeenCalledTimes(1);
    expect(googleBooks).toHaveBeenCalledTimes(1);
    expect(openLibraryRelated).not.toHaveBeenCalled();
  });

  it("utilise l'autre édition Open Library si Google Books ne fournit pas de résumé", async () => {
    const { metadata, googleBooks, openLibraryRelated } = setup({
      googleBooks: async () => [],
    });

    const [result] = await metadata.search("9782871294276");

    expect(result?.description).toBe("Résumé d'une autre édition.");
    expect(googleBooks).toHaveBeenCalledTimes(1);
    expect(openLibraryRelated).toHaveBeenCalledTimes(1);
  });

  it("utilise l'autre édition Open Library si Google Books échoue", async () => {
    const { metadata, openLibraryRelated } = setup({
      googleBooks: async () => {
        throw new Error("Google Books indisponible");
      },
    });

    const [result] = await metadata.search("9782871294276");

    expect(result?.description).toBe("Résumé d'une autre édition.");
    expect(openLibraryRelated).toHaveBeenCalledTimes(1);
  });

  it("utilise Google Books quand la BnF et Open Library n'ont aucun résultat", async () => {
    const { metadata, openLibraryRelated } = setup({
      bnf: async () => [],
      openLibrary: async () => [],
    });

    const [result] = await metadata.search("9782871294276");

    expect(result?.description).toBe("Résumé Google Books.");
    expect(openLibraryRelated).not.toHaveBeenCalled();
  });

  it("ne sollicite les autres fournisseurs que pour un ISBN", async () => {
    const { metadata, bnf, openLibrary, openLibraryRelated, googleBooks } = setup({});

    await metadata.search("Naruto");

    expect(openLibrary).toHaveBeenCalledWith("Naruto");
    expect(bnf).not.toHaveBeenCalled();
    expect(googleBooks).not.toHaveBeenCalled();
    expect(openLibraryRelated).not.toHaveBeenCalled();
  });

  it("bascule sur la BnF pour le texte quand Open Library échoue ou ne trouve rien", async () => {
    const failing = setup({
      openLibrary: async () => {
        throw new Error("Open Library indisponible");
      },
    });
    await expect(failing.metadata.search("Naruto")).resolves.toEqual([base]);
    expect(failing.openLibrary).toHaveBeenCalledWith("Naruto");
    expect(failing.bnf).toHaveBeenCalledWith("Naruto");
    expect(failing.googleBooks).not.toHaveBeenCalled();
    expect(failing.openLibraryRelated).not.toHaveBeenCalled();

    const empty = setup({ openLibrary: async () => [] });
    await expect(empty.metadata.search("Naruto")).resolves.toEqual([base]);
    expect(empty.bnf).toHaveBeenCalledWith("Naruto");
  });

  it("propage l'échec quand Open Library et la BnF échouent pour le texte", async () => {
    const bothFail = setup({
      openLibrary: async () => {
        throw new Error("Open Library indisponible");
      },
      bnf: async () => {
        throw new Error("BnF indisponible");
      },
    });

    await expect(bothFail.metadata.search("Naruto")).rejects.toThrow("Open Library indisponible");
  });

  it("s'arrête dès que la BnF a une description", async () => {
    const { metadata, openLibrary, openLibraryRelated, googleBooks } = setup({
      bnf: async () => [withDescription("Résumé BnF.")],
    });

    const [result] = await metadata.search("9782871294276");

    expect(result?.description).toBe("Résumé BnF.");
    expect(openLibrary).not.toHaveBeenCalled();
    expect(googleBooks).not.toHaveBeenCalled();
    expect(openLibraryRelated).not.toHaveBeenCalled();
  });
});
