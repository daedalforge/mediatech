import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createGoogleBooksMetadataProvider } from "./google.js";
import type { FetchLike } from "./provider.js";

const ISBN = "9782871294276";
const ORDERLES_ISBN = "9782897860363";
const printFeed = readFileSync(
  new URL("./__fixtures__/google-feed-orderles-print.xml", import.meta.url),
  "utf8",
);
const ebookFeed = readFileSync(
  new URL("./__fixtures__/google-feed-orderles-ebook.xml", import.meta.url),
  "utf8",
);

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function textResponse(text: string, contentType: string, status = 200): Response {
  return new Response(text, { status, headers: { "content-type": contentType } });
}

function viewApiResponse(infoUrl: string | null): string {
  const info = infoUrl === null ? {} : { info_url: infoUrl };
  return `var _GBSBookInfo = ${JSON.stringify({ [`ISBN:${ISBN}`]: info })};`;
}

function pageResponse(html: string): Response {
  return new Response(Buffer.from(html, "latin1"), {
    status: 200,
    headers: { "content-type": "text/html; charset=ISO-8859-1" },
  });
}

function feedResponse(xml: string): Response {
  return new Response(xml, {
    status: 200,
    headers: { "content-type": "application/atom+xml; charset=UTF-8" },
  });
}

function feedEntryXml(entry: {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly isbn: string;
  readonly description?: string;
}): string {
  const description =
    entry.description === undefined ? "" : `<dc:description>${entry.description}</dc:description>`;
  return `<entry><id>http://www.google.com/books/feeds/volumes/${entry.id}</id><title type='text'>${entry.title}</title><dc:creator>${entry.author}</dc:creator><dc:identifier>${entry.id}</dc:identifier><dc:identifier>ISBN:${entry.isbn}</dc:identifier><dc:language>fr</dc:language>${description}<dc:title>${entry.title}</dc:title></entry>`;
}

function feedXml(...entries: string[]): string {
  return `<?xml version='1.0' encoding='UTF-8'?><feed xmlns='http://www.w3.org/2005/Atom' xmlns:dc='http://purl.org/dc/terms'>${entries.join("")}</feed>`;
}

describe("createGoogleBooksMetadataProvider", () => {
  it("utilise l'API officielle quand une clé est configurée", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.hostname === "www.googleapis.com") {
        return jsonResponse({
          items: [
            {
              volumeInfo: {
                title: "Naruto 03",
                authors: ["Masashi Kishimoto"],
                description: "<p>Un résumé &amp; utile.</p>",
              },
            },
          ],
        });
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createGoogleBooksMetadataProvider({
      fetch: fetchMock,
      now: () => 0,
      apiKey: "cle-test",
    });

    const [result] = await provider.search(ISBN);

    expect(result).toEqual({
      title: "Naruto 03",
      author: "Masashi Kishimoto",
      isbn: ISBN,
      description: "Un résumé & utile.",
      tags: [],
      cover: null,
      source: "Google Books",
    });
    expect(calls).toHaveLength(1);
    const apiUrl = new URL(calls[0] ?? "");
    expect(apiUrl.searchParams.get("q")).toBe(`isbn:${ISBN}`);
    expect(apiUrl.searchParams.get("key")).toBe("cle-test");
  });

  it("sans clé, lit la description de la page Google Books via ViewAPI", async () => {
    const calls: string[] = [];
    const html = `<html><head><meta name="title" content="Naruto, tome 3 &#8212; édition française"><meta name="description" content="Naruto est un gar&#231;on un peu sp&eacute;cial &amp; très ambitieux."></head></html>`;
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.hostname === "books.google.com" && url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
      }
      if (url.hostname === "books.google.com" && url.searchParams.get("id") === "abc") {
        return pageResponse(html);
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search(ISBN);

    expect(result).toMatchObject({
      title: "Naruto, tome 3 — édition française",
      author: "",
      isbn: ISBN,
      description: "Naruto est un garçon un peu spécial & très ambitieux.",
      tags: [],
      cover: null,
    });
    expect(calls).toHaveLength(2);
    expect(calls.some((call) => call.includes("googleapis.com"))).toBe(false);
  });

  it("bascule sur ViewAPI et la page si l'API officielle échoue", async () => {
    const html = `<html><head><meta name="title" content="Naruto, tome 3"><meta name="description" content="Résumé depuis la page."></head></html>`;
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "www.googleapis.com") return jsonResponse({ error: "quota" }, 429);
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
      }
      if (url.searchParams.get("id") === "abc") return pageResponse(html);
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createGoogleBooksMetadataProvider({
      fetch: fetchMock,
      now: () => 0,
      apiKey: "quota-epuise",
    });

    const [result] = await provider.search(ISBN);

    expect(result?.description).toBe("Résumé depuis la page.");
  });

  it("complète une notice de l'API officielle sans description avec la page", async () => {
    const html = `<html><head><meta name="title" content="Naruto, tome 3"><meta name="description" content="Résumé depuis la page."></head></html>`;
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "www.googleapis.com") {
        return jsonResponse({ items: [{ volumeInfo: { title: "Naruto 3", authors: ["Masashi Kishimoto"] } }] });
      }
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
      }
      if (url.searchParams.get("id") === "abc") return pageResponse(html);
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createGoogleBooksMetadataProvider({
      fetch: fetchMock,
      now: () => 0,
      apiKey: "cle-test",
    });

    const [result] = await provider.search(ISBN);

    expect(result).toMatchObject({
      title: "Naruto 3",
      author: "Masashi Kishimoto",
      description: "Résumé depuis la page.",
    });
  });

  it("retourne un résultat avec le titre seul si aucune description n'existe", async () => {
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
      }
      return pageResponse(`<html><head><meta name="title" content="Naruto, tome 3"></head></html>`);
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search(ISBN);

    expect(result).toMatchObject({ title: "Naruto, tome 3", description: null });
  });

  it("complète la description avec une autre édition du flux Google Books", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(
          `var _GBSBookInfo = ${JSON.stringify({
            [`ISBN:${ORDERLES_ISBN}`]: {
              info_url: "https://books.google.com/books?id=xBxXswEACAAJ",
            },
          })};`,
          "application/javascript",
        );
      }
      if (url.pathname === "/books/feeds/volumes") {
        return feedResponse(url.searchParams.get("q") === `isbn:${ORDERLES_ISBN}` ? printFeed : ebookFeed);
      }
      if (url.searchParams.get("id") === "xBxXswEACAAJ") {
        return pageResponse(
          `<html><head><meta name="title" content="La Couronne du Vampire"></head></html>`,
        );
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search(ORDERLES_ISBN);

    expect(result).toMatchObject({
      title: "Les Orderles",
      author: "Martin Daneau",
      isbn: ORDERLES_ISBN,
      description: expect.stringContaining("redoutables vampires"),
      tags: [],
      cover: null,
    });
    expect(
      calls.some((call) =>
        new URL(call).searchParams.get("q")?.includes('intitle:"Les Orderles"'),
      ),
    ).toBe(true);
  });

  it("retrouve une autre édition d'un ouvrage multi-auteurs avec le premier auteur", async () => {
    const multiAuthorPrintFeed = printFeed.replace(
      "<dc:creator>Martin Daneau</dc:creator>",
      "<dc:creator>Martin Daneau</dc:creator>\n    <dc:creator>Jacques Ravenne</dc:creator>",
    );
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(
          `var _GBSBookInfo = ${JSON.stringify({
            [`ISBN:${ORDERLES_ISBN}`]: {
              info_url: "https://books.google.com/books?id=xBxXswEACAAJ",
            },
          })};`,
          "application/javascript",
        );
      }
      if (url.pathname === "/books/feeds/volumes") {
        const query = url.searchParams.get("q");
        if (query === `isbn:${ORDERLES_ISBN}`) return feedResponse(multiAuthorPrintFeed);
        if (query === 'intitle:"Les Orderles" inauthor:"Martin Daneau"') {
          return feedResponse(ebookFeed);
        }
        throw new Error(`requête inattendue : ${query}`);
      }
      if (url.searchParams.get("id") === "xBxXswEACAAJ") {
        return pageResponse(
          `<html><head><meta name="title" content="Les Orderles"></head></html>`,
        );
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search(ORDERLES_ISBN);

    expect(result).toMatchObject({
      title: "Les Orderles",
      author: "Martin Daneau, Jacques Ravenne",
      isbn: ORDERLES_ISBN,
      description: expect.stringContaining("redoutables vampires"),
      tags: [],
      cover: null,
    });
    expect(
      calls.some(
        (call) =>
          new URL(call).searchParams.get("q") ===
          'intitle:"Les Orderles" inauthor:"Martin Daneau"',
      ),
    ).toBe(true);
  });

  it("essaie une requête large et accepte un auteur abrégé pour une autre édition", async () => {
    const felinIsbn = "9782819506256";
    const exactFeed = feedXml(
      feedEntryXml({
        id: "exact",
        title: "Félin pour l'autre",
        author: "Sabine Vendrély",
        isbn: felinIsbn,
      }),
    );
    const relatedFeed = feedXml(
      feedEntryXml({
        id: "related",
        title: "Felin Pour L'autre",
        author: "S. C. Vendrely",
        isbn: "9781532978401",
        description:
          "Mozart vit sa vie de chat avec son humain, Alexandre, écrivain solitaire avec qui il partage une grande affection.",
      }),
    );
    const strictQuery = `intitle:"Félin pour l'autre" inauthor:"Sabine Vendrély"`;
    const broadQuery = "Félin pour l'autre Sabine Vendrély";
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(
          `var _GBSBookInfo = ${JSON.stringify({
            [`ISBN:${felinIsbn}`]: {
              info_url: "https://books.google.com/books?id=exact",
            },
          })};`,
          "application/javascript",
        );
      }
      if (url.pathname === "/books/feeds/volumes") {
        const query = url.searchParams.get("q");
        if (query === `isbn:${felinIsbn}`) return feedResponse(exactFeed);
        if (query === strictQuery) return feedResponse(exactFeed);
        if (query === broadQuery) return feedResponse(relatedFeed);
        throw new Error(`requête inattendue : ${query}`);
      }
      if (url.searchParams.get("id") === "exact") {
        return pageResponse(
          `<html><head><meta name="title" content="Félin pour l'autre"></head></html>`,
        );
      }
      throw new Error("requête inattendue : " + url.toString());
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search(felinIsbn);

    expect(result).toMatchObject({
      title: "Félin pour l'autre",
      author: "Sabine Vendrély",
      isbn: felinIsbn,
      description:
        "Mozart vit sa vie de chat avec son humain, Alexandre, écrivain solitaire avec qui il partage une grande affection.",
      tags: [],
      cover: null,
    });
    expect(calls.some((call) => new URL(call).searchParams.get("q") === broadQuery)).toBe(true);
  });

  it("ignore une page sans titre ni description et une réponse ViewAPI sans livre", async () => {
    const noPageData = createGoogleBooksMetadataProvider({
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.searchParams.get("jscmd") === "viewapi") {
          return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
        }
        return pageResponse("<html><head></head></html>");
      },
      now: () => 0,
    });
    await expect(noPageData.search(ISBN)).resolves.toEqual([]);

    const noInfo = createGoogleBooksMetadataProvider({
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.searchParams.get("jscmd") === "viewapi") {
          return textResponse(viewApiResponse(null), "application/javascript");
        }
        throw new Error("la page ne doit pas être appelée");
      },
      now: () => 0,
    });
    await expect(noInfo.search(ISBN)).resolves.toEqual([]);
  });

  it("ne suit pas une URL de page qui n'est pas un hôte Google Books", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://exemple.test/books?id=abc"), "application/javascript");
      }
      throw new Error("la page ne doit pas être appelée");
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    await expect(provider.search(ISBN)).resolves.toEqual([]);
    expect(calls).toHaveLength(2);
  });

  it("ne suit pas une URL de page invalide", async () => {
    const provider = createGoogleBooksMetadataProvider({
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.searchParams.get("jscmd") === "viewapi") {
          return textResponse(viewApiResponse("pas une url"), "application/javascript");
        }
        throw new Error("la page ne doit pas être appelée");
      },
      now: () => 0,
    });

    await expect(provider.search(ISBN)).resolves.toEqual([]);
  });

  it("décode les entités HTML et conserve les entités invalides", async () => {
    const html = `<html><head><meta name="title" content="Naruto"><meta name="description" content="Caf&#xe9; &#x110000; &#99999999; &inconnue; &amp; th&eacute;."></head></html>`;
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
      }
      return pageResponse(html);
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search(ISBN);

    expect(result?.description).toBe("Café &#x110000; &#99999999; &inconnue; & thé.");
  });

  it("rejette une réponse ViewAPI invalide", async () => {
    for (const body of ["pas une réponse", "var _GBSBookInfo = {oops", "var _GBSBookInfo = [];"]) {
      const provider = createGoogleBooksMetadataProvider({
        fetch: async () => textResponse(body, "application/javascript"),
        now: () => 0,
      });
      await expect(provider.search(ISBN)).rejects.toThrow(/invalide/);
    }
  });

  it("ignore un payload officiel illisible et utilise la page", async () => {
    const html = `<html><head><meta name="title" content="Naruto, tome 3"><meta name="description" content="Résumé depuis la page."></head></html>`;
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "www.googleapis.com") return jsonResponse({ items: "pas un tableau" });
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
      }
      return pageResponse(html);
    };
    const provider = createGoogleBooksMetadataProvider({
      fetch: fetchMock,
      now: () => 0,
      apiKey: "cle-test",
    });

    const [result] = await provider.search(ISBN);

    expect(result?.description).toBe("Résumé depuis la page.");
  });

  it("retombe sur la balise title si le meta titre est absent", async () => {
    const html = `<html><head><title>Naruto, tome 3 - Google Livres</title><meta name="description" content="Résumé."></head></html>`;
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
      }
      return pageResponse(html);
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search(ISBN);

    expect(result?.title).toBe("Naruto, tome 3");
  });

  it("détecte l'encodage dans la page quand l'en-tête est absent", async () => {
    const html = `<html><head><meta charset="utf-8"><meta name="title" content="Naruto"><meta name="description" content="Résumé français."></head></html>`;
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      if (url.searchParams.get("jscmd") === "viewapi") {
        return textResponse(viewApiResponse("https://books.google.com/books?id=abc"), "application/javascript");
      }
      return new Response(Buffer.from(html, "utf8"), {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const provider = createGoogleBooksMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const [result] = await provider.search(ISBN);

    expect(result?.description).toBe("Résumé français.");
  });

  it("ignore les recherches qui ne sont pas des ISBN", async () => {
    const provider = createGoogleBooksMetadataProvider({
      fetch: async () => {
        throw new Error("aucune requête attendue");
      },
      now: () => 0,
    });

    await expect(provider.search("Naruto")).resolves.toEqual([]);
  });

  it("signale une panne quand ViewAPI et la page sont indisponibles", async () => {
    const provider = createGoogleBooksMetadataProvider({
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.searchParams.get("jscmd") === "viewapi") return textResponse("down", "text/plain", 503);
        return pageResponse("<html></html>");
      },
      now: () => 0,
    });

    await expect(provider.search(ISBN)).rejects.toThrow(/503/);
  });

  it("met les résultats en cache puis recommence après expiration", async () => {
    let fetchCount = 0;
    let clock = 0;
    const fetchMock: FetchLike = async () => {
      fetchCount += 1;
      return jsonResponse({
        items: [{ volumeInfo: { title: "Naruto 03", description: "Un résumé." } }],
      });
    };
    const provider = createGoogleBooksMetadataProvider({
      fetch: fetchMock,
      now: () => clock,
      cacheTtlMs: 1_000,
      apiKey: "cle-test",
    });

    await provider.search(ISBN);
    await provider.search(ISBN);
    expect(fetchCount).toBe(1);

    clock = 1_001;
    await provider.search(ISBN);
    expect(fetchCount).toBe(2);
  });
});
