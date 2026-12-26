import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { SqliteCoverCacheRepository } from "./repository.js";
import { CoverService, CoverServiceError, type CoverFetch } from "./service.js";

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function setup(fetchImpl: CoverFetch, now = () => new Date("2026-12-26T10:00:00.000Z")) {
  db = openDatabase(":memory:");
  migrate(db);
  const repository = new SqliteCoverCacheRepository(db);
  const service = new CoverService(repository, { fetch: fetchImpl, now });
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

  it("bascule sur Google Books si Open Library ne trouve pas l’image", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("googleapis.com")) {
        return googleResponse("http://books.google.com/books/content?id=abc&printsec=frontcover");
      }
      return imageResponse([9, 8], "image/png");
    });

    const image = await service.resolve("9782070368228");
    expect(image).toMatchObject({ contentType: "image/png", source: "google-books" });
    expect(calls[0]).toContain("covers.openlibrary.org/b/isbn/9782070368228-L.jpg");
    expect(calls[1]).toContain("googleapis.com/books/v1/volumes?q=isbn");
    expect(calls[2]).toBe("https://books.google.com/books/content?id=abc&printsec=frontcover");
    expect(repository.find("9782070368228")?.status).toBe("found");
  });

  it("met en cache négativement un ISBN sans image", async () => {
    const calls: string[] = [];
    const { repository, service } = setup(async (input) => {
      calls.push(String(input));
      if (String(input).includes("covers.openlibrary.org")) {
        return new Response(null, { status: 404 });
      }
      return googleResponse(null);
    });

    expect(await service.resolve("9782266307307")).toBeNull();
    expect(calls).toHaveLength(2);
    expect(repository.find("9782266307307")).toMatchObject({ status: "missing", data: null });
    expect(await service.resolve("9782266307307")).toBeNull();
    expect(calls).toHaveLength(2);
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
      if (String(input).includes("covers.openlibrary.org")) {
        return new Response(null, { status: 404 });
      }
      return googleResponse(null);
    }, () => now);
    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toBe(2);
    now = new Date(now.getTime() + 25 * 60 * 60 * 1000);
    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toBe(4);
  });

  it("refuse une image de type invalide ou trop volumineuse", async () => {
    const { service } = setup(async (input) => {
      if (String(input).includes("covers.openlibrary.org")) return imageResponse([1], "text/html");
      return googleResponse(null);
    });
    expect(await service.resolve("9782070368228")).toBeNull();

    await db?.close();
    db = null;
    const tooBig = setup(async (input) => {
      if (String(input).includes("covers.openlibrary.org")) {
        return imageResponse([1], "image/jpeg", { "content-length": "999999999" });
      }
      return googleResponse(null);
    });
    expect(await tooBig.service.resolve("9782070368228")).toBeNull();
  });

  it("ignore une URL d’image Google hors des hôtes autorisés", async () => {
    const calls: string[] = [];
    const { service } = setup(async (input) => {
      calls.push(String(input));
      if (String(input).includes("covers.openlibrary.org")) {
        return new Response(null, { status: 404 });
      }
      return googleResponse("http://exemple.test/piege.jpg");
    });
    expect(await service.resolve("9782070368228")).toBeNull();
    expect(calls).toHaveLength(2);
  });
});
