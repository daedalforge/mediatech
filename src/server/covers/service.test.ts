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

function imageResponse(bytes: number[] = [1, 2, 3], contentType = "image/jpeg", headers: Record<string, string> = {}) {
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

describe("CoverService", () => {
  it("récupère la couverture Open Library puis la sert depuis le cache", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      calls.push(String(input));
      return imageResponse();
    });

    const image = await service.resolve("9782070368228");
    expect(image).toMatchObject({ contentType: "image/jpeg", source: "openlibrary" });
    expect(image?.data).toEqual(Buffer.from([1, 2, 3]));
    expect(calls).toEqual([
      "https://covers.openlibrary.org/b/isbn/9782070368228-L.jpg?default=false",
    ]);
    expect(repository.find("9782070368228")).toMatchObject({
      status: "found",
      contentType: "image/jpeg",
      source: "openlibrary",
    });

    await service.resolve("9782070368228");
    expect(calls).toHaveLength(1);
  });

  it("bascule sur Google Books ViewAPI sans clé si Open Library ne trouve pas l’image", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      calls.push(url);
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
    expect(calls[0]).toContain("covers.openlibrary.org/b/isbn/9782070368228-L.jpg");
    expect(calls[1]).toContain("books.google.com/books?jscmd=viewapi");
    expect(calls[2]).toBe("https://books.google.com/books/content?id=abc&printsec=frontcover");
    expect(repository.find("9782070368228")?.status).toBe("found");
  });

  it("utilise l’API Google Books officielle avec sa clé quand elle est configurée", async () => {
    const calls: string[] = [];
    const { service } = setup(
      async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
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
    expect(calls).toHaveLength(3);
    expect(calls[1]).toContain("googleapis.com/books/v1/volumes?q=isbn");
    expect(calls[2]).toBe("https://books.google.com/books/content?id=cle&printsec=frontcover");
  });

  it("se replie sur ViewAPI quand l’API Google officielle échoue", async () => {
    const calls: string[] = [];
    const { service } = setup(
      async (input) => {
        const url = String(input);
        calls.push(url);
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
    expect(calls).toHaveLength(4);
    expect(calls[1]).toContain("googleapis.com");
    expect(calls[2]).toContain("books.google.com/books?jscmd=viewapi");
  });

  it("considère une absence ViewAPI comme définitive même si l’API Google échoue", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(
      async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
        if (url.includes("googleapis.com")) {
          return new Response(JSON.stringify({ error: "quota" }), {
            status: 429,
            headers: { "content-type": "application/json" },
          });
        }
        if (url.includes("books.google.com/books?")) return viewApiResponse("9782070368228", null);
        return bnfMissing();
      },
      undefined,
      { googleBooksApiKey: "cle-google" },
    );

    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toHaveLength(4);
    expect(repository.find("9782070368228")).toMatchObject({ status: "missing", data: null });
  });

  it("signale une réponse Google ViewAPI invalide", async () => {
    const { service } = setup(async (input) => {
      const url = String(input);
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) {
        return new Response("<html>indisponible</html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      return bnfMissing();
    });
    await expect(service.resolve("9782070368228")).rejects.toBeInstanceOf(CoverServiceError);
  });

  it("récupère la couverture via l’API BnF en dernier repli", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782505123347", null);
      return imageResponse([4, 5], "image/jpeg");
    });

    const image = await service.resolve("9782505123347");
    expect(image).toMatchObject({ source: "bnf", contentType: "image/jpeg" });
    expect(image?.data).toEqual(Buffer.from([4, 5]));
    expect(calls).toHaveLength(3);
    expect(calls[2]).toContain("openapi.bnf.fr/couverture/image/image/recupererImage");
    expect(calls[2]).toContain("ISBN=9782505123347");
    expect(calls[2]).toContain("couverture=1");
    expect(calls[2]).toContain("taille=originale");
    expect(calls[2]).toContain("largeur=500");
    expect(calls[2]).toContain("hauteur=750");
    expect(repository.find("9782505123347")).toMatchObject({ status: "found", source: "bnf" });
    expect(service.metadata("9782505123347")).toEqual({
      source: "bnf",
      fetchedAt: "2026-12-26T10:00:00.000Z",
    });
  });

  it("considère l’erreur 500 de l’API BnF comme une absence de couverture", async () => {
    const { service } = setup(async (input) => {
      const url = String(input);
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782505123347", null);
      return bnfMissing();
    });
    expect(await service.resolve("9782505123347")).toBeNull();
    expect(service.metadata("9782505123347")).toBeNull();
  });

  it("ne met pas en cache une panne de l’API BnF", async () => {
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782505123347", null);
      throw new Error("BnF indisponible");
    });
    await expect(service.resolve("9782505123347")).rejects.toBeInstanceOf(CoverServiceError);
    expect(repository.find("9782505123347")).toBeNull();
  });

  it("met en cache négativement un ISBN sans image", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("covers.openlibrary.org")) {
        return new Response(null, { status: 404 });
      }
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782266307307", null);
      return bnfMissing();
    });

    expect(await service.resolve("9782266307307")).toBeNull();
    expect(calls).toHaveLength(3);
    expect(repository.find("9782266307307")).toMatchObject({ status: "missing", data: null });
    expect(await service.resolve("9782266307307")).toBeNull();
    expect(calls).toHaveLength(3);
  });

  it("ne met pas en cache une panne des deux fournisseurs", async () => {
    let now = new Date("2026-12-26T10:00:00.000Z");
    const { repository, service } = setup(async () => {
      throw new Error("réseau indisponible");
    }, () => now);
    await expect(service.resolve("9782070368228")).rejects.toBeInstanceOf(CoverServiceError);
    expect(repository.find("9782070368228")).toBeNull();

    now = new Date(now.getTime() + 25 * 60 * 60 * 1000);
    await expect(service.resolve("9782070368228")).rejects.toBeInstanceOf(CoverServiceError);
  });

  it("retente un cache négatif expiré", async () => {
    let now = new Date("2026-12-26T10:00:00.000Z");
    let calls = 0;
    const { service } = setup(async (input) => {
      calls += 1;
      const url = String(input);
      if (url.includes("covers.openlibrary.org")) {
        return new Response(null, { status: 404 });
      }
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782070368228", null);
      return bnfMissing();
    }, () => now);
    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toBe(3);
    now = new Date(now.getTime() + 25 * 60 * 60 * 1000);
    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toBe(6);
  });

  it("refuse une image de type invalide ou trop volumineuse", async () => {
    const { service } = setup(async (input) => {
      const url = String(input);
      if (url.includes("covers.openlibrary.org")) return imageResponse([1], "text/html");
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782070368228", null);
      return bnfMissing();
    });
    expect(await service.resolve("9782070368228")).toBeNull();

    await db?.close();
    db = null;
    const tooBig = setup(async (input) => {
      const url = String(input);
      if (url.includes("covers.openlibrary.org")) {
        return imageResponse([1], "image/jpeg", { "content-length": "999999999" });
      }
      if (url.includes("books.google.com/books?")) return viewApiResponse("9782070368228", null);
      return bnfMissing();
    });
    expect(await tooBig.service.resolve("9782070368228")).toBeNull();
  });

  it("ignore une URL d’image Google hors des hôtes autorisés", async () => {
    const calls: string[] = [];
    const { service } = setup(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("covers.openlibrary.org")) {
        return new Response(null, { status: 404 });
      }
      if (url.includes("books.google.com/books?")) {
        return viewApiResponse("9782070368228", "http://exemple.test/piege.jpg");
      }
      return bnfMissing();
    });
    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toHaveLength(3);
  });
});
