import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { SqliteCoverCacheRepository } from "./repository.js";
import {
  CoverService,
  CoverServiceError,
  type CoverFetch,
  type CoverServiceOptions,
} from "./service.js";

const printFeed = readFileSync(
  new URL("../metadata/__fixtures__/google-feed-orderles-print.xml", import.meta.url),
  "utf8",
);
const ebookFeed = readFileSync(
  new URL("../metadata/__fixtures__/google-feed-orderles-ebook.xml", import.meta.url),
  "utf8",
);

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function setup(
  fetchImpl: CoverFetch,
  now = () => new Date("2026-12-26T10:00:00.000Z"),
  options: Partial<CoverServiceOptions> = {},
) {
  db = openDatabase(":memory:");
  migrate(db);
  const repository = new SqliteCoverCacheRepository(db);
  const service = new CoverService(repository, { fetch: fetchImpl, now, ...options });
  return { db, repository, service };
}

function imageResponse(
  bytes: number[] = [1, 2, 3],
  contentType = "image/jpeg",
  headers: Record<string, string> = {},
) {
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: { "content-type": contentType, ...headers },
  });
}

function googleResponse(url: string | null) {
  return new Response(
    JSON.stringify({
      items: url === null ? [] : [{ volumeInfo: { imageLinks: { thumbnail: url } } }],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function bnfMissing() {
  return new Response("<html>Erreur interne du serveur</html>", {
    status: 500,
    headers: { "content-type": "text/html" },
  });
}

function viewApiResponse(isbn: string, url: string | null) {
  const payload = url === null ? {} : { [`ISBN:${isbn}`]: { thumbnail_url: url } };
  return new Response(`var _GBSBookInfo = ${JSON.stringify(payload)};`, {
    status: 200,
    headers: { "content-type": "application/javascript" },
  });
}

function feedResponse(xml: string): Response {
  return new Response(xml, {
    status: 200,
    headers: { "content-type": "application/atom+xml; charset=UTF-8" },
  });
}

describe("CoverService", () => {
  it("récupère la couverture BnF en priorité, avec ses paramètres, puis la sert depuis le cache", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      calls.push(String(input));
      return imageResponse();
    });

    const image = await service.resolve("9782070368228");

    expect(image).toMatchObject({ contentType: "image/jpeg", source: "bnf" });
    expect(image?.data).toEqual(Buffer.from([1, 2, 3]));
    expect(calls).toHaveLength(1);
    const bnfUrl = new URL(calls[0] ?? "");
    expect(bnfUrl.origin + bnfUrl.pathname).toBe(
      "https://openapi.bnf.fr/couverture/image/image/recupererImage",
    );
    expect(bnfUrl.searchParams.get("ISBN")).toBe("9782070368228");
    expect(bnfUrl.searchParams.get("couverture")).toBe("1");
    expect(bnfUrl.searchParams.get("taille")).toBe("originale");
    expect(bnfUrl.searchParams.get("largeur")).toBe("500");
    expect(bnfUrl.searchParams.get("hauteur")).toBe("750");
    expect(repository.find("9782070368228")).toMatchObject({
      status: "found",
      contentType: "image/jpeg",
      source: "bnf",
    });
    expect(service.metadata("9782070368228")).toEqual({
      source: "bnf",
      fetchedAt: "2026-12-26T10:00:00.000Z",
    });

    await service.resolve("9782070368228");
    expect(calls).toHaveLength(1);
  });

  it("bascule sur Open Library quand la BnF est indisponible", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("openapi.bnf.fr")) throw new Error("BnF indisponible");
      if (url.includes("covers.openlibrary.org")) return imageResponse([9, 8], "image/png");
      throw new Error("requête inattendue : " + url);
    });

    const image = await service.resolve("9782070368228");

    expect(image).toMatchObject({ contentType: "image/png", source: "openlibrary" });
    expect(image?.data).toEqual(Buffer.from([9, 8]));
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("openapi.bnf.fr");
    expect(calls[1]).toContain("covers.openlibrary.org/b/isbn/9782070368228-L.jpg");
    expect(repository.find("9782070368228")).toMatchObject({
      status: "found",
      source: "openlibrary",
    });
  });

  it("bascule sur Google Books ViewAPI sans clé si la BnF et Open Library n’ont pas d’image", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("openapi.bnf.fr")) return bnfMissing();
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) {
        return viewApiResponse(
          "9782070368228",
          "http://books.google.com/books/content?id=abc&printsec=frontcover",
        );
      }
      return imageResponse([9, 8], "image/png");
    });

    const image = await service.resolve("9782070368228");

    expect(image).toMatchObject({ contentType: "image/png", source: "google-books" });
    expect(calls).toHaveLength(4);
    expect(calls[0]).toContain("openapi.bnf.fr");
    expect(calls[1]).toContain("covers.openlibrary.org");
    expect(calls[2]).toContain("books.google.com/books?jscmd=viewapi");
    expect(calls[3]).toBe("https://books.google.com/books/content?id=abc&printsec=frontcover");
    expect(repository.find("9782070368228")?.status).toBe("found");
  });

  it("bascule sur l’API Google officielle avec sa clé quand la BnF et Open Library sont indisponibles", async () => {
    const calls: string[] = [];
    const { service } = setup(
      async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("openapi.bnf.fr")) throw new Error("BnF indisponible");
        if (url.includes("covers.openlibrary.org")) throw new Error("Open Library indisponible");
        if (url.includes("googleapis.com")) {
          expect(new URL(url).searchParams.get("key")).toBe("cle-google");
          return googleResponse("https://books.google.com/books/content?id=cle&printsec=frontcover");
        }
        if (url.includes("books.google.com/books?")) {
          throw new Error("ViewAPI ne doit pas être appelé si l’API officielle répond.");
        }
        return imageResponse([5, 6], "image/png");
      },
      undefined,
      { googleBooksApiKey: "cle-google" },
    );

    const image = await service.resolve("9782070368228");

    expect(image).toMatchObject({ source: "google-books", contentType: "image/png" });
    expect(calls).toHaveLength(4);
    expect(calls[0]).toContain("openapi.bnf.fr");
    expect(calls[1]).toContain("covers.openlibrary.org");
    expect(calls[2]).toContain("googleapis.com/books/v1/volumes?q=isbn");
    expect(calls[3]).toBe("https://books.google.com/books/content?id=cle&printsec=frontcover");
  });

  it("se replie sur ViewAPI quand l’API Google officielle échoue", async () => {
    const calls: string[] = [];
    const { service } = setup(
      async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("openapi.bnf.fr")) return bnfMissing();
        if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
        if (url.includes("googleapis.com")) {
          return new Response(JSON.stringify({ error: "quota" }), {
            status: 429,
            headers: { "content-type": "application/json" },
          });
        }
        if (url.includes("books.google.com/books?")) {
          return viewApiResponse(
            "9782070368228",
            "https://books.google.com/books/content?id=seconde-chance&printsec=frontcover",
          );
        }
        return imageResponse([7], "image/jpeg");
      },
      undefined,
      { googleBooksApiKey: "cle-google" },
    );

    const image = await service.resolve("9782070368228");

    expect(image).toMatchObject({ source: "google-books", contentType: "image/jpeg" });
    expect(calls).toHaveLength(5);
    expect(calls[2]).toContain("googleapis.com");
    expect(calls[3]).toContain("books.google.com/books?jscmd=viewapi");
    expect(calls[4]).toBe(
      "https://books.google.com/books/content?id=seconde-chance&printsec=frontcover",
    );
  });

  it("utilise ViewAPI quand l’API Google officielle ne trouve pas d’image", async () => {
    const calls: string[] = [];
    const { service } = setup(
      async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("openapi.bnf.fr")) return bnfMissing();
        if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
        if (url.includes("googleapis.com")) return googleResponse(null);
        if (url.includes("books.google.com/books?")) {
          return viewApiResponse(
            "9782070368228",
            "https://books.google.com/books/content?id=fallback&printsec=frontcover",
          );
        }
        return imageResponse([2], "image/jpeg");
      },
      undefined,
      { googleBooksApiKey: "cle-google" },
    );

    const image = await service.resolve("9782070368228");

    expect(image).toMatchObject({ source: "google-books", contentType: "image/jpeg" });
    expect(calls).toHaveLength(5);
    expect(calls[2]).toContain("googleapis.com");
    expect(calls[3]).toContain("books.google.com/books?jscmd=viewapi");
    expect(calls[4]).toContain("books.google.com/books/content?id=fallback");
  });

  it("retrouve la couverture dans une autre édition du flux Google Books", async () => {
    const calls: string[] = [];
    const { service } = setup(async (input) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.hostname === "openapi.bnf.fr") return bnfMissing();
      if (url.hostname === "covers.openlibrary.org") return new Response(null, { status: 404 });
      if (url.searchParams.get("jscmd") === "viewapi") {
        return viewApiResponse("9782897860363", null);
      }
      if (url.pathname === "/books/feeds/volumes") {
        return feedResponse(
          url.searchParams.get("q") === "isbn:9782897860363" ? printFeed : ebookFeed,
        );
      }
      if (url.pathname === "/books/content") return imageResponse([4, 5], "image/jpeg");
      throw new Error("requête inattendue : " + url.toString());
    });

    const image = await service.resolve("9782897860363");

    expect(image).toMatchObject({ source: "google-books", contentType: "image/jpeg" });
    expect(image?.data).toEqual(Buffer.from([4, 5]));
    expect(calls).toHaveLength(6);
    expect(calls[2]).toContain("books.google.com/books?jscmd=viewapi");
    expect(calls[3]).toContain("books.google.com/books/feeds/volumes?q=isbn%3A9782897860363");
    expect(calls[4]).toContain("books.google.com/books/feeds/volumes?q=intitle");
    expect(calls[5]).toContain("books.google.com/books/content?id=eDw7DwAAQBAJ");
  });

  it("considère une absence ViewAPI comme définitive même si l’API Google échoue", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(
      async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("openapi.bnf.fr")) return bnfMissing();
        if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
        if (url.includes("googleapis.com")) {
          return new Response(JSON.stringify({ error: "quota" }), {
            status: 429,
            headers: { "content-type": "application/json" },
          });
        }
        if (url.includes("books.google.com/books?")) return viewApiResponse("9782070368228", null);
        return imageResponse();
      },
      undefined,
      { googleBooksApiKey: "cle-google" },
    );

    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toHaveLength(5);
    expect(repository.find("9782070368228")).toMatchObject({ status: "missing", data: null });
  });

  it("ignore une réponse ViewAPI invalide si une autre source confirme l’absence", async () => {
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      if (url.includes("openapi.bnf.fr")) return bnfMissing();
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) {
        return new Response("<html>indisponible</html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      return imageResponse();
    });

    expect(await service.resolve("9782070368228")).toBeNull();
    expect(repository.find("9782070368228")).toMatchObject({ status: "missing", data: null });
  });

  it("considère l’erreur 500 de l’API BnF comme une absence de couverture", async () => {
    const { service } = setup(async (input) => {
      const url = String(input);
      if (url.includes("openapi.bnf.fr")) return bnfMissing();
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782505123347", null);
      return imageResponse();
    });

    expect(await service.resolve("9782505123347")).toBeNull();
    expect(service.metadata("9782505123347")).toBeNull();
  });

  it("considère l’absence confirmée par Open Library et Google malgré une panne BnF", async () => {
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      if (url.includes("openapi.bnf.fr")) throw new Error("BnF indisponible");
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782505123347", null);
      return imageResponse();
    });

    expect(await service.resolve("9782505123347")).toBeNull();
    expect(repository.find("9782505123347")).toMatchObject({ status: "missing", data: null });
  });

  it("ne met pas en cache une panne de toutes les sources", async () => {
    let now = new Date("2026-12-26T10:00:00.000Z");
    let attempts = 0;
    const { repository, service } = setup(async () => {
      attempts += 1;
      throw new Error("réseau indisponible");
    }, () => now);

    await expect(service.resolve("9782070368228")).rejects.toBeInstanceOf(CoverServiceError);
    expect(attempts).toBe(4);
    expect(repository.find("9782070368228")).toBeNull();

    now = new Date(now.getTime() + 25 * 60 * 60 * 1000);
    await expect(service.resolve("9782070368228")).rejects.toBeInstanceOf(CoverServiceError);
    expect(attempts).toBe(8);
  });

  it("met en cache négativement un ISBN sans image et retente après expiration", async () => {
    let now = new Date("2026-12-26T10:00:00.000Z");
    let calls = 0;
    const { repository, service } = setup(async (input) => {
      calls += 1;
      const url = String(input);
      if (url.includes("openapi.bnf.fr")) return bnfMissing();
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782266307307", null);
      return imageResponse();
    }, () => now);

    expect(await service.resolve("9782266307307")).toBeNull();
    expect(calls).toBe(4);
    expect(repository.find("9782266307307")).toMatchObject({ status: "missing", data: null });
    expect(await service.resolve("9782266307307")).toBeNull();
    expect(calls).toBe(4);

    now = new Date(now.getTime() + 25 * 60 * 60 * 1000);
    expect(await service.resolve("9782266307307")).toBeNull();
    expect(calls).toBe(8);
  });

  it("refuse une image de type invalide ou trop volumineuse", async () => {
    const { service } = setup(async (input) => {
      const url = String(input);
      if (url.includes("openapi.bnf.fr")) return bnfMissing();
      if (url.includes("covers.openlibrary.org")) return imageResponse([1], "text/html");
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782070368228", null);
      return imageResponse();
    });
    expect(await service.resolve("9782070368228")).toBeNull();

    await db?.close();
    db = null;
    const tooBig = setup(async (input) => {
      const url = String(input);
      if (url.includes("openapi.bnf.fr")) return bnfMissing();
      if (url.includes("covers.openlibrary.org")) {
        return imageResponse([1], "image/jpeg", { "content-length": "999999999" });
      }
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782070368228", null);
      return imageResponse();
    });
    expect(await tooBig.service.resolve("9782070368228")).toBeNull();
  });

  it("ignore une URL d’image Google hors des hôtes autorisés", async () => {
    const calls: string[] = [];
    const { service } = setup(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("openapi.bnf.fr")) return bnfMissing();
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) {
        return viewApiResponse("9782070368228", "http://exemple.test/piege.jpg");
      }
      return imageResponse();
    });

    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toHaveLength(4);
  });
});
