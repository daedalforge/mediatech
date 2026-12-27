import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createGoogleFeedClient,
  findGoogleFeedEntryByIsbn,
  googleRelatedFeedQuery,
  googleRelatedFeedQueries,
  normalizeGoogleImageUrl,
  parseGoogleBooksFeed,
  selectRelatedGoogleFeedEntry,
} from "./google-feed.js";

const printXml = readFileSync(
  new URL("./__fixtures__/google-feed-orderles-print.xml", import.meta.url),
  "utf8",
);
const ebookXml = readFileSync(
  new URL("./__fixtures__/google-feed-orderles-ebook.xml", import.meta.url),
  "utf8",
);

function feedResponse(xml: string, status = 200): Response {
  return new Response(xml, {
    status,
    headers: { "content-type": "application/atom+xml; charset=UTF-8" },
  });
}

describe("parseGoogleBooksFeed", () => {
  it("extrait les notices, ISBN et vignette du flux Atom", () => {
    const entries = parseGoogleBooksFeed(printXml);
    expect(entries).toEqual([
      {
        id: "http://www.google.com/books/feeds/volumes/xBxXswEACAAJ",
        title: "Les Orderles",
        author: "Martin Daneau",
        description: null,
        language: "fr",
        isbns: ["2897860367", "9782897860363"],
        thumbnailUrl: null,
      },
    ]);

    const [ebook] = parseGoogleBooksFeed(ebookXml);
    expect(ebook).toMatchObject({
      title: "Les Orderles",
      author: "Martin Daneau",
      language: "fr",
      isbns: ["9782897860387", "2897860383"],
      thumbnailUrl:
        "https://books.google.com/books/content?id=eDw7DwAAQBAJ&printsec=frontcover&img=1&zoom=5&edge=curl&source=gbs_gdata",
    });
    expect(ebook?.description).toContain("redoutables vampires");
  });

  it("retourne une liste vide pour un flux sans notice", () => {
    expect(
      parseGoogleBooksFeed("<feed xmlns='http://www.w3.org/2005/Atom'></feed>"),
    ).toEqual([]);
  });

  it("rejette un flux invalide ou sans racine feed", () => {
    for (const xml of ["", "<feed>", "<html></html>", "pas une réponse"]) {
      expect(() => parseGoogleBooksFeed(xml)).toThrow(/invalide/);
    }
  });
});

describe("Google Books — autre édition", () => {
  it("retrouve l'entrée par ISBN et construit la requête titre/auteur", () => {
    const [entry] = parseGoogleBooksFeed(printXml);
    if (!entry) throw new Error("Notice de test absente.");
    expect(findGoogleFeedEntryByIsbn([entry], "978-2-89786-036-3")).toEqual(entry);
    expect(findGoogleFeedEntryByIsbn([entry], "9782897860387")).toBeNull();
    expect(googleRelatedFeedQuery(entry)).toBe(
      'intitle:"Les Orderles" inauthor:"Martin Daneau"',
    );
  });

  it("ne garde que le premier auteur pour une notice multi-auteurs", () => {
    const [entry] = parseGoogleBooksFeed(printXml);
    if (!entry) throw new Error("Notice de test absente.");
    expect(
      googleRelatedFeedQuery({ ...entry, author: "Eric Giacometti, Jacques Ravenne" }),
    ).toBe('intitle:"Les Orderles" inauthor:"Eric Giacometti"');
  });

  it("propose une requête large après la requête titre/auteur", () => {
    const [entry] = parseGoogleBooksFeed(printXml);
    if (!entry) throw new Error("Notice de test absente.");
    expect(googleRelatedFeedQueries(entry)).toEqual([
      'intitle:"Les Orderles" inauthor:"Martin Daneau"',
      "Les Orderles Martin Daneau",
    ]);
    expect(googleRelatedFeedQueries({ ...entry, author: "" })).toEqual([
      'intitle:"Les Orderles"',
      "Les Orderles",
    ]);
    expect(googleRelatedFeedQueries({ ...entry, title: "" })).toEqual([]);
  });

  it("privilégie une autre édition de la même langue avec la description", () => {
    const [print] = parseGoogleBooksFeed(printXml);
    const [ebook] = parseGoogleBooksFeed(ebookXml);
    if (!print || !ebook) throw new Error("Notices de test absentes.");
    expect(selectRelatedGoogleFeedEntry([print, ebook], print, "description")).toEqual(ebook);
    expect(selectRelatedGoogleFeedEntry([print, ebook], print, "thumbnail")).toEqual(ebook);
  });

  it("ignore un livre d'un autre auteur ou d'un autre titre", () => {
    const [print] = parseGoogleBooksFeed(printXml);
    const [ebook] = parseGoogleBooksFeed(ebookXml);
    if (!print || !ebook) throw new Error("Notices de test absentes.");
    expect(
      selectRelatedGoogleFeedEntry(
        [{ ...ebook, author: "Autre Personne" }, { ...ebook, title: "Autre titre" }],
        print,
        "description",
      ),
    ).toBeNull();
  });

  it("accepte une autre édition dont le prénom de l'auteur est abrégé", () => {
    const [print] = parseGoogleBooksFeed(printXml);
    const [ebook] = parseGoogleBooksFeed(ebookXml);
    if (!print || !ebook) throw new Error("Notices de test absentes.");
    const exact = { ...print, title: "Félin pour l'autre", author: "Sabine Vendrély" };
    const candidate = {
      ...ebook,
      title: "Felin Pour L'autre",
      author: "S. C. Vendrely",
    };
    expect(selectRelatedGoogleFeedEntry([candidate], exact, "description")).toEqual(candidate);
  });

  it("refuse deux prénoms complets différents qui partagent une initiale", () => {
    const [print] = parseGoogleBooksFeed(printXml);
    const [ebook] = parseGoogleBooksFeed(ebookXml);
    if (!print || !ebook) throw new Error("Notices de test absentes.");
    const exact = { ...print, author: "John Smith" };
    const candidate = { ...ebook, author: "Jane Smith" };
    expect(selectRelatedGoogleFeedEntry([candidate], exact, "description")).toBeNull();
  });
});

describe("normalizeGoogleImageUrl", () => {
  it("passe en HTTPS et refuse les hôtes non Google", () => {
    expect(
      normalizeGoogleImageUrl(
        "http://books.google.com/books/content?id=abc&printsec=frontcover",
      ),
    ).toBe("https://books.google.com/books/content?id=abc&printsec=frontcover");
    expect(normalizeGoogleImageUrl("https://exemple.test/image.jpg")).toBeNull();
    expect(normalizeGoogleImageUrl("data:image/png;base64,abc")).toBeNull();
    expect(normalizeGoogleImageUrl("pas une url")).toBeNull();
  });
});

describe("createGoogleFeedClient", () => {
  it("interroge le flux avec la requête et un User-Agent", async () => {
    const calls: string[] = [];
    const client = createGoogleFeedClient({
      fetch: async (input, init) => {
        calls.push(String(input));
        expect(new Headers(init?.headers).get("Accept")).toBe("application/atom+xml");
        expect(new Headers(init?.headers).get("User-Agent")).toContain("Mediatech");
        return feedResponse(printXml);
      },
      userAgent: "Mediatech/test",
    });

    const entries = await client.search("isbn:9782897860363");

    expect(entries).toHaveLength(1);
    const url = new URL(calls[0] ?? "");
    expect(url.origin + url.pathname).toBe("https://books.google.com/books/feeds/volumes");
    expect(url.searchParams.get("q")).toBe("isbn:9782897860363");
  });

  it("signale une panne HTTP, une réponse vide ou trop volumineuse", async () => {
    const unavailable = createGoogleFeedClient({
      fetch: async () => feedResponse("panne", 503),
    });
    await expect(unavailable.search("isbn:9782897860363")).rejects.toThrow(/503/);

    const empty = createGoogleFeedClient({
      fetch: async () =>
        new Response("", {
          status: 200,
          headers: { "content-type": "application/atom+xml" },
        }),
    });
    await expect(empty.search("isbn:9782897860363")).rejects.toThrow(/invalide/);

    const tooLarge = createGoogleFeedClient({
      fetch: async () => feedResponse(printXml),
      maxBytes: 10,
    });
    await expect(tooLarge.search("isbn:9782897860363")).rejects.toThrow(/invalide/);
  });
});
