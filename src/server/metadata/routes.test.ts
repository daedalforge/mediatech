import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import type { BooksStore } from "../books/repository.js";
import type { BookMetadata } from "../../shared/api.js";
import type { MetadataProvider } from "./provider.js";

let app: FastifyInstance | null = null;

const books: BooksStore = {
  list: () => [],
  findById: () => null,
  insert: () => {},
  update: () => {},
  delete: () => false,
};

async function setup(metadata: MetadataProvider): Promise<FastifyInstance> {
  app = buildApp({
    books,
    metadata,
    today: () => "2026-12-25",
    newId: () => "test-id",
  });
  await app.ready();
  return app;
}

afterEach(async () => {
  await app?.close();
  app = null;
});

describe("API /api/metadata/search", () => {
  it("transmet la recherche nettoyée au fournisseur", async () => {
    const received: string[] = [];
    const metadata: MetadataProvider = {
      search: async (query) => {
        received.push(query);
        const results: BookMetadata[] = [];
        return results;
      },
    };
    const server = await setup(metadata);
    const response = await server.inject({ method: "GET", url: "/api/metadata/search?q=%20Dune%20" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
    expect(received).toEqual(["Dune"]);
  });

  it("refuse une requête vide ou trop longue", async () => {
    const server = await setup({ search: async () => [] });
    const empty = await server.inject({ method: "GET", url: "/api/metadata/search?q=%20%20" });
    expect(empty.statusCode).toBe(400);
    expect(empty.json()).toMatchObject({ error: expect.stringContaining("q") });

    const tooLong = await server.inject({
      method: "GET",
      url: "/api/metadata/search?q=" + "a".repeat(201),
    });
    expect(tooLong.statusCode).toBe(400);
  });

  it("retourne 502 quand le service de métadonnées échoue", async () => {
    const server = await setup({
      search: async () => {
        throw new Error("Open Library down");
      },
    });
    const response = await server.inject({ method: "GET", url: "/api/metadata/search?q=Dune" });
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({ error: "Le service de métadonnées est indisponible." });
  });
});
