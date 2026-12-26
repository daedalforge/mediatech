import { afterEach, describe, expect, it } from "vitest";
import type { BookMetadata } from "../../shared/api.js";
import {
  createTestServer,
  registerAccount,
  type TestServer,
} from "../../test/server.js";
import type { MetadataProvider } from "./provider.js";

let server: TestServer | null = null;
let cookie = "";

async function setup(metadata: MetadataProvider): Promise<TestServer> {
  server = createTestServer({ metadata });
  cookie = (await registerAccount(server)).cookie;
  return server;
}

afterEach(async () => {
  await server?.close();
  server = null;
  cookie = "";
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
    const current = await setup(metadata);
    const response = await current.app.inject({
      method: "GET",
      url: "/api/metadata/search?q=%20Dune%20",
      headers: { cookie },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
    expect(received).toEqual(["Dune"]);
  });

  it("refuse une requête vide ou trop longue", async () => {
    const current = await setup({ search: async () => [] });
    const empty = await current.app.inject({
      method: "GET",
      url: "/api/metadata/search?q=%20%20",
      headers: { cookie },
    });
    expect(empty.statusCode).toBe(400);
    expect(empty.json()).toMatchObject({ error: expect.stringContaining("q") });

    const tooLong = await current.app.inject({
      method: "GET",
      url: "/api/metadata/search?q=" + "a".repeat(201),
      headers: { cookie },
    });
    expect(tooLong.statusCode).toBe(400);
  });

  it("retourne 502 quand le service de métadonnées échoue", async () => {
    const current = await setup({
      search: async () => {
        throw new Error("Open Library down");
      },
    });
    const response = await current.app.inject({
      method: "GET",
      url: "/api/metadata/search?q=Dune",
      headers: { cookie },
    });
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({ error: "Le service de métadonnées est indisponible." });
  });

  it("exige une session", async () => {
    const current = await setup({ search: async () => [] });
    const response = await current.app.inject({
      method: "GET",
      url: "/api/metadata/search?q=Dune",
    });
    expect(response.statusCode).toBe(401);
  });
});
