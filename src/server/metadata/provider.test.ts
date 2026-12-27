import { describe, expect, it } from "vitest";
import { createOpenLibraryMetadataProvider, type FetchLike } from "./provider.js";

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

describe("createOpenLibraryMetadataProvider", () => {
  it("cherche par titre/auteur et enrichit les résultats", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL1W",
              title: "  Dune  ",
              author_name: ["Frank Herbert", "Brian Herbert"],
              isbn: ["123456789x", "9782266307307"],
              cover_i: 123,
              subject: ["Science fiction", "Fiction", "Desert"],
            },
            {
              title: "Sans clé",
              subject: ["Essai"],
              author_name: ["Auteur"],
              isbn: ["123456789x"],
              description: "Un essai.",
              series: "Saga",
            },
            {
              key: "https://exemple.invalide/works/OL3W",
              title: null,
            },
          ],
        });
      }
      if (url.pathname === "/works/OL1W") {
        return jsonResponse({
          description: { type: "text", value: "Un désert." },
          subjects: ["Science fiction", "Fiction", "Desert", "Autre"],
        });
      }
      throw new Error("requête inattendue : " + url.toString());
    };

    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });
    const results = await provider.search("  Dune  ");

    const searchUrl = new URL(calls[0] ?? "");
    expect(searchUrl.searchParams.get("q")).toBe("Dune");
    expect(searchUrl.searchParams.get("limit")).toBe("5");
    expect(searchUrl.searchParams.get("fields")).toContain("subject");
    expect(searchUrl.searchParams.get("fields")).toContain("description");
    expect(searchUrl.searchParams.get("fields")).toContain("series");
    expect(searchUrl.searchParams.has("isbn")).toBe(false);

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      title: "Dune",
      author: "Frank Herbert, Brian Herbert",
      isbn: "9782266307307",
      description: "Un désert.",
      tags: ["science fiction", "fiction", "desert"],
      cover: "https://covers.openlibrary.org/b/id/123-L.jpg",
      source: "Open Library",
    });
    expect(results[1]).toEqual({
      title: "Sans clé",
      author: "Auteur",
      isbn: "123456789X",
      description: "Un essai.",
      tags: ["saga", "essai"],
      cover: null,
      source: "Open Library",
    });
    expect(calls).toHaveLength(2);
  });

  it("normalise une recherche par ISBN et conserve l'ISBN demandé", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      return jsonResponse({
        docs: [
          {
            title: "1984",
            author_name: ["George Orwell"],
            isbn: ["9780000000000"],
            cover_i: 42,
          },
        ],
      });
    };
    const provider = createOpenLibraryMetadataProvider({
      fetch: fetchMock,
      now: () => 0,
      baseUrl: "https://openlibrary.org/",
      coversBaseUrl: "https://covers.openlibrary.org/",
    });
    const results = await provider.search("978-2-07-036822-8");
    const seenUrl = new URL(calls[0] ?? "");
    expect(seenUrl.searchParams.get("isbn")).toBe("9782070368228");
    expect(seenUrl.searchParams.has("q")).toBe(false);
    expect(results[0]?.isbn).toBe("9782070368228");
  });

  it("récupère la description et la collection d'une recherche par ISBN", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL9W",
              title: "Tome",
              author_name: ["Auteur"],
              isbn: ["9780000000002"],
              description: { type: "text", value: "Résumé depuis la recherche." },
              subject: ["Aventure"],
            },
          ],
        });
      }
      if (url.pathname === "/works/OL9W") {
        return jsonResponse({ type: { key: "/type/redirect" }, location: "/works/OL8W" });
      }
      if (url.pathname === "/isbn/9780000000002.json") {
        return jsonResponse({
          series: ["Ma série", "Série longue"],
          works: [{ key: "/works/OL9W" }],
        });
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search("978-0-00-000000-2");

    expect(calls.some((call) => call.endsWith("/isbn/9780000000002.json"))).toBe(true);
    expect(calls.some((call) => call.includes("/editions.json"))).toBe(false);
    expect(result?.description).toBe("Résumé depuis la recherche.");
    expect(result?.title).toBe("Ma série : Tome");
    expect(result?.tags).toEqual(["ma série", "série longue", "aventure"]);
  });

  it("complète la description d'un ISBN avec celle d'une autre édition du même ouvrage", async () => {
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL10W",
              title: "Naruto 03",
              author_name: ["Masashi Kishimoto"],
              isbn: ["9782871294276"],
            },
          ],
        });
      }
      if (url.pathname === "/works/OL10W") return jsonResponse({ subjects: [] });
      if (url.pathname === "/isbn/9782871294276.json") {
        return jsonResponse({ languages: [{ key: "/languages/fre" }] });
      }
      if (url.pathname === "/works/OL10W/editions.json") {
        return jsonResponse({
          entries: [
            { description: "An English summary.", languages: [{ key: "/languages/eng" }] },
            { description: "Un résumé français.", languages: [{ key: "/languages/fre" }] },
          ],
        });
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search("9782871294276");

    expect(result?.description).toBe("Un résumé français.");
  });

  it("utilise une description d'une autre langue si la langue demandée n'en a pas", async () => {
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL10W",
              title: "Naruto 03",
              author_name: ["Masashi Kishimoto"],
              isbn: ["9782871294276"],
            },
          ],
        });
      }
      if (url.pathname === "/works/OL10W") return jsonResponse({ subjects: [] });
      if (url.pathname === "/isbn/9782871294276.json") {
        return jsonResponse({ languages: [{ key: "/languages/fre" }] });
      }
      if (url.pathname === "/works/OL10W/editions.json") {
        return jsonResponse({
          entries: [
            { description: "An English summary.", languages: [{ key: "/languages/eng" }] },
          ],
        });
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search("9782871294276");

    expect(result?.description).toBe("An English summary.");
  });

  it("tolère l'échec de la recherche des autres éditions", async () => {
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL10W",
              title: "Naruto 03",
              author_name: ["Masashi Kishimoto"],
              isbn: ["9782871294276"],
            },
          ],
        });
      }
      if (url.pathname === "/works/OL10W") return jsonResponse({ subjects: [] });
      if (url.pathname === "/isbn/9782871294276.json") return jsonResponse({});
      if (url.pathname === "/works/OL10W/editions.json") {
        return jsonResponse({ error: "indisponible" }, 503);
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search("9782871294276");

    expect(result?.description).toBeNull();
  });

  it("ne cherche pas d'autre édition pour une recherche titre/auteur", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL11W",
              title: "Naruto",
              author_name: ["Masashi Kishimoto"],
            },
          ],
        });
      }
      if (url.pathname === "/works/OL11W") return jsonResponse({ subjects: [] });
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search("Naruto");

    expect(result?.description).toBeNull();
    expect(calls.some((call) => call.includes("/editions.json"))).toBe(false);
  });

  it("ne cherche pas d'autre édition quand le repli inter-éditions est désactivé", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL10W",
              title: "Naruto 03",
              author_name: ["Masashi Kishimoto"],
              isbn: ["9782871294276"],
            },
          ],
        });
      }
      if (url.pathname === "/works/OL10W") return jsonResponse({ subjects: [] });
      if (url.pathname === "/isbn/9782871294276.json") {
        return jsonResponse({ languages: [{ key: "/languages/fre" }] });
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createOpenLibraryMetadataProvider({
      fetch: fetchMock,
      now: () => 0,
      siblingDescriptions: false,
    });

    const [result] = await provider.search("9782871294276");

    expect(result?.description).toBeNull();
    expect(calls.some((call) => call.includes("/editions.json"))).toBe(false);
  });

  it("préfixe le titre par la série seulement pour une recherche par ISBN", async () => {
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL5W",
              title: "La Communauté de l'anneau",
              author_name: ["J. R. R. Tolkien"],
              isbn: ["9780000000003"],
              series: ["Le Seigneur des Anneaux"],
            },
          ],
        });
      }
      if (url.pathname === "/works/OL5W") return jsonResponse({ subjects: [] });
      if (url.pathname === "/isbn/9780000000003.json") {
        return jsonResponse({ series: ["Le Seigneur des Anneaux"] });
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [byIsbn] = await provider.search("9780000000003");
    expect(byIsbn?.title).toBe("Le Seigneur des Anneaux : La Communauté de l'anneau");
    expect(byIsbn?.tags).toEqual(["le seigneur des anneaux"]);

    const [byTitle] = await provider.search("La Communauté de l'anneau");
    expect(byTitle?.title).toBe("La Communauté de l'anneau");
    expect(byTitle?.tags).toEqual(["le seigneur des anneaux"]);
  });

  it("ne répète pas la série déjà présente au début du titre par ISBN", async () => {
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL6W",
              title: "Boruto : two blue vortex. 1",
              author_name: ["Masashi Kishimoto"],
              isbn: ["9780000000004"],
            },
          ],
        });
      }
      if (url.pathname === "/works/OL6W") return jsonResponse({ subjects: [] });
      if (url.pathname === "/isbn/9780000000004.json") {
        return jsonResponse({ series: ["Boruto"] });
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search("9780000000004");
    expect(result?.title).toBe("Boruto : two blue vortex. 1");
    expect(result?.tags).toEqual(["boruto"]);
  });

  it("tolère une édition ou une description indisponible par ISBN", async () => {
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/search.json") {
        return jsonResponse({ docs: [{ key: "/works/OL9W", title: "Tome" }] });
      }
      if (url.pathname === "/works/OL9W") return jsonResponse({ subjects: [] });
      return jsonResponse({ series: 42 }, 404);
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });
    const [result] = await provider.search("9780000000002");
    expect(result).toMatchObject({ title: "Tome", description: null, tags: [] });

    const malformedEdition = createOpenLibraryMetadataProvider({
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.pathname === "/search.json") {
          return jsonResponse({ docs: [{ key: "/works/OL9W", title: "Tome" }] });
        }
        if (url.pathname === "/works/OL9W") return jsonResponse({});
        return jsonResponse({ series: 42 });
      },
      now: () => 0,
    });
    const [fallback] = await malformedEdition.search("9780000000002");
    expect(fallback?.tags).toEqual([]);
  });

  it("met les résultats en cache puis recommence après expiration", async () => {
    let fetchCount = 0;
    let clock = 0;
    const fetchMock: FetchLike = async () => {
      fetchCount += 1;
      return jsonResponse({ docs: [{ title: "Livre", author_name: ["Auteur"], cover_i: 7 }] });
    };
    const provider = createOpenLibraryMetadataProvider({
      fetch: fetchMock,
      now: () => clock,
      cacheTtlMs: 1_000,
    });

    await provider.search("Livre");
    await provider.search("Livre");
    expect(fetchCount).toBe(1);

    clock = 1_001;
    await provider.search("Livre");
    expect(fetchCount).toBe(2);
  });

  it("tolère des détails de notice indisponibles", async () => {
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [
            {
              key: "/works/OL1W",
              title: "Livre",
              subject: ["Philosophie"],
              cover_i: null,
            },
          ],
        });
      }
      return jsonResponse({ error: "indisponible" }, 503);
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });
    const results = await provider.search("livre");
    expect(results).toEqual([
      {
        title: "Livre",
        author: "",
        isbn: null,
        description: null,
        tags: ["philosophie"],
        cover: null,
        source: "Open Library",
      },
    ]);
  });

  it("rejette une erreur HTTP ou une réponse invalide d'Open Library", async () => {
    const unavailable = createOpenLibraryMetadataProvider({
      fetch: async () => jsonResponse({ error: "down" }, 503),
      now: () => 0,
    });
    await expect(unavailable.search("livre")).rejects.toThrow(/503/);

    const malformed = createOpenLibraryMetadataProvider({
      fetch: async () => jsonResponse({ docs: "pas un tableau" }),
      now: () => 0,
    });
    await expect(malformed.search("livre")).rejects.toThrow(/Réponse Open Library invalide/);
  });

  it("tronque les textes trop longs sans casser la validation", async () => {
    const longText = "a".repeat(800);
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/search.json") {
        return jsonResponse({
          docs: [{
            key: "/works/OL1W",
            title: "t".repeat(140),
            author_name: ["a".repeat(100)],
          }],
        });
      }
      return jsonResponse({ description: longText, subjects: ["s".repeat(90), "utile"] });
    };
    const provider = createOpenLibraryMetadataProvider({ fetch: fetchMock, now: () => 0 });
    const [result] = await provider.search("livre");
    expect(result?.title.length).toBe(120);
    expect(result?.author.length).toBe(80);
    expect(result?.description?.length).toBe(700);
    expect(result?.description?.endsWith("…")).toBe(true);
    expect(result?.tags).toEqual(["utile"]);
  });
});
