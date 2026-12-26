import { afterEach, describe, expect, it } from "vitest";
import { createTestServer, registerAccount, type TestServer } from "../../test/server.js";
import type { CoverFetch } from "./service.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

const imageBytes = [1, 2, 3, 4];

function imageResponse() {
  return new Response(new Uint8Array(imageBytes), {
    status: 200,
    headers: { "content-type": "image/jpeg" },
  });
}

describe("API couvertures", () => {
  it("sert une image récupérée puis la sert depuis le cache", async () => {
    const calls: string[] = [];
    const fetchMock: CoverFetch = async (input) => {
      calls.push(String(input));
      return imageResponse();
    };
    server = createTestServer({ coverFetch: fetchMock });
    const account = await registerAccount(server);

    const response = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/9782070368228",
      headers: { cookie: account.cookie },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("image/jpeg");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.from(response.rawPayload)).toEqual(Buffer.from(imageBytes));
    expect(calls).toHaveLength(1);

    const resolved = await server.app.inject({
      method: "POST",
      url: "/api/covers/isbn/978-2-07-036822-8/resolve",
      headers: { cookie: account.cookie },
    });
    expect(resolved.statusCode).toBe(200);
    expect(resolved.json()).toEqual({ cover: "/api/covers/isbn/9782070368228" });
    expect(calls).toHaveLength(1);
  });

  it("retourne 404 sans image et 400 pour un ISBN invalide", async () => {
    const calls: string[] = [];
    const fetchMock: CoverFetch = async (input) => {
      calls.push(String(input));
      if (String(input).includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    server = createTestServer({ coverFetch: fetchMock });
    const account = await registerAccount(server);

    const missing = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/9782266307307",
      headers: { cookie: account.cookie },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: "Aucune couverture trouvée pour cet ISBN." });
    expect(calls).toHaveLength(2);

    const invalid = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/pas-un-isbn",
      headers: { cookie: account.cookie },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({ error: "ISBN invalide." });
    expect(calls).toHaveLength(2);
  });

  it("retourne 502 quand les fournisseurs échouent, sans mettre en cache", async () => {
    let attempts = 0;
    const fetchMock: CoverFetch = async () => {
      attempts += 1;
      throw new Error("réseau indisponible");
    };
    server = createTestServer({ coverFetch: fetchMock });
    const account = await registerAccount(server);

    const response = await server.app.inject({
      method: "POST",
      url: "/api/covers/isbn/9782070368228/resolve",
      headers: { cookie: account.cookie },
    });
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({ error: "Le service de couvertures est indisponible." });
    expect(attempts).toBe(2);

    await server.app.inject({
      method: "POST",
      url: "/api/covers/isbn/9782070368228/resolve",
      headers: { cookie: account.cookie },
    });
    expect(attempts).toBe(4);
  });

  it("exige une session", async () => {
    server = createTestServer();
    const response = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/9782070368228",
    });
    expect(response.statusCode).toBe(401);
  });
});
