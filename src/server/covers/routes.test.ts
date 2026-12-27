import { afterEach, describe, expect, it } from "vitest";
import { createTestServer, registerAccount, type TestServer } from "../../test/server.js";
import type { CoverFetch } from "./service.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

const imageBytes = [1, 2, 3, 4];
const uploadBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function defaultLibraryId(server: TestServer, cookie: string): Promise<string> {
  const response = await server.app.inject({
    method: "GET",
    url: "/api/libraries",
    headers: { cookie },
  });
  const libraries = response.json() as Array<{ id: string }>;
  const first = libraries[0];
  if (!first) throw new Error("Bibliothèque de test absente.");
  return first.id;
}

function imageResponse() {
  return new Response(new Uint8Array(imageBytes), {
    status: 200,
    headers: { "content-type": "image/jpeg" },
  });
}

function bnfMissingResponse() {
  return new Response("<html>Erreur interne du serveur</html>", {
    status: 500,
    headers: { "content-type": "text/html" },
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
    expect(calls[0]).toContain("openapi.bnf.fr/couverture/image/image/recupererImage");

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
      const url = String(input);
      calls.push(url);
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) {
        return new Response("var _GBSBookInfo = {};", {
          status: 200,
          headers: { "content-type": "application/javascript" },
        });
      }
      return bnfMissingResponse();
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
    expect(calls).toHaveLength(3);

    const invalid = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/pas-un-isbn",
      headers: { cookie: account.cookie },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({ error: "ISBN invalide." });
    expect(calls).toHaveLength(3);
  });

  it("sert une couverture Google Books via ViewAPI sans clé API", async () => {
    const calls: string[] = [];
    const fetchMock: CoverFetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("openapi.bnf.fr")) return bnfMissingResponse();
      if (url.includes("covers.openlibrary.org")) return new Response(null, { status: 404 });
      if (url.includes("books.google.com/books?")) {
        return new Response(
          `var _GBSBookInfo = ${JSON.stringify({
            "ISBN:9782070368228": {
              thumbnail_url: "https://books.google.com/books/content?id=abc&printsec=frontcover",
            },
          })};`,
          { status: 200, headers: { "content-type": "application/javascript" } },
        );
      }
      return new Response(new Uint8Array(imageBytes), {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    };
    server = createTestServer({ coverFetch: fetchMock });
    const account = await registerAccount(server);

    const response = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/9782070368228",
      headers: { cookie: account.cookie },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("image/png");
    expect(Buffer.from(response.rawPayload)).toEqual(Buffer.from(imageBytes));
    expect(calls[2]).toContain("books.google.com/books?jscmd=viewapi");
  });

  it("sert une couverture Open Library quand la BnF n’en a pas", async () => {
    const calls: string[] = [];
    const fetchMock: CoverFetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("openapi.bnf.fr")) return bnfMissingResponse();
      if (url.includes("covers.openlibrary.org")) return imageResponse();
      throw new Error("Google Books ne doit pas être interrogé");
    };
    server = createTestServer({ coverFetch: fetchMock });
    const account = await registerAccount(server);

    const response = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/9782505123347",
      headers: { cookie: account.cookie },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("image/jpeg");
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("openapi.bnf.fr/couverture/image/image/recupererImage");
    expect(calls[1]).toContain("covers.openlibrary.org/b/isbn/9782505123347-L.jpg");
  });

  it("expose la provenance et la date de récupération d’une couverture", async () => {
    const fetchMock: CoverFetch = async () => imageResponse();
    server = createTestServer({ coverFetch: fetchMock });
    const account = await registerAccount(server);

    const resolved = await server.app.inject({
      method: "POST",
      url: "/api/covers/isbn/978-2-07-036822-8/resolve",
      headers: { cookie: account.cookie },
    });
    expect(resolved.statusCode).toBe(200);

    const meta = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/978-2-07-036822-8/meta",
      headers: { cookie: account.cookie },
    });
    expect(meta.statusCode).toBe(200);
    expect(meta.json()).toEqual({
      source: "bnf",
      fetchedAt: "2026-12-26T10:00:00.000Z",
    });

    const unknown = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/9782266307307/meta",
      headers: { cookie: account.cookie },
    });
    expect(unknown.statusCode).toBe(404);

    const invalid = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/pas-un-isbn/meta",
      headers: { cookie: account.cookie },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({ error: "ISBN invalide." });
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
    expect(attempts).toBe(3);

    await server.app.inject({
      method: "POST",
      url: "/api/covers/isbn/9782070368228/resolve",
      headers: { cookie: account.cookie },
    });
    expect(attempts).toBe(6);
  });

  it("exige une session", async () => {
    server = createTestServer();
    const response = await server.app.inject({
      method: "GET",
      url: "/api/covers/isbn/9782070368228",
    });
    expect(response.statusCode).toBe(401);
  });

  it("téléverse une couverture dans une bibliothèque puis la sert", async () => {
    server = createTestServer();
    const account = await registerAccount(server);
    const libraryId = await defaultLibraryId(server, account.cookie);

    const upload = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${libraryId}/covers`,
      headers: { cookie: account.cookie, "content-type": "image/png" },
      payload: uploadBytes,
    });
    expect(upload.statusCode).toBe(201);
    const { cover } = upload.json() as { cover: string };
    expect(cover).toMatch(/^\/api\/covers\/uploads\/id-\d+$/);

    const served = await server.app.inject({
      method: "GET",
      url: cover,
      headers: { cookie: account.cookie },
    });
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toBe("image/png");
    expect(served.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.from(served.rawPayload)).toEqual(uploadBytes);
    expect(server.uploads.find(cover.slice(cover.lastIndexOf("/") + 1))?.libraryId).toBe(libraryId);
  });

  it("cloisonne le téléversement et la lecture des couvertures par bibliothèque", async () => {
    server = createTestServer();
    const account = await registerAccount(server);
    const libraryId = await defaultLibraryId(server, account.cookie);
    const upload = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${libraryId}/covers`,
      headers: { cookie: account.cookie, "content-type": "application/octet-stream" },
      payload: uploadBytes,
    });
    expect(upload.statusCode).toBe(201);
    const { cover } = upload.json() as { cover: string };

    const other = await registerAccount(server, {
      displayName: "Autre compte",
      email: "autre@exemple.fr",
    });
    const foreignUpload = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${libraryId}/covers`,
      headers: { cookie: other.cookie, "content-type": "application/octet-stream" },
      payload: uploadBytes,
    });
    expect(foreignUpload.statusCode).toBe(404);
    expect(foreignUpload.json()).toEqual({ error: `Bibliothèque introuvable : ${libraryId}.` });

    const foreignRead = await server.app.inject({
      method: "GET",
      url: cover,
      headers: { cookie: other.cookie },
    });
    expect(foreignRead.statusCode).toBe(404);
    expect(foreignRead.json()).toEqual({ error: "Couverture introuvable." });

    const anonymousRead = await server.app.inject({ method: "GET", url: cover });
    expect(anonymousRead.statusCode).toBe(401);
  });

  it("autorise un membre invité à téléverser et à lire la couverture partagée", async () => {
    server = createTestServer();
    const owner = await registerAccount(server, {
      displayName: "Albert Camus",
      email: "albert@exemple.fr",
    });
    const member = await registerAccount(server, {
      displayName: "Camille Claudel",
      email: "camille@exemple.fr",
    });
    const libraryId = await defaultLibraryId(server, owner.cookie);
    const invitation = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${libraryId}/invitations`,
      headers: { cookie: owner.cookie },
      payload: { email: member.user.email },
    });
    expect(invitation.statusCode).toBe(201);
    const invitationId = (invitation.json() as { id: string }).id;
    const accepted = await server.app.inject({
      method: "POST",
      url: `/api/invitations/${invitationId}/accept`,
      headers: { cookie: member.cookie },
    });
    expect(accepted.statusCode).toBe(204);

    const upload = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${libraryId}/covers`,
      headers: { cookie: member.cookie, "content-type": "application/octet-stream" },
      payload: uploadBytes,
    });
    expect(upload.statusCode).toBe(201);
    const { cover } = upload.json() as { cover: string };
    const readByOwner = await server.app.inject({
      method: "GET",
      url: cover,
      headers: { cookie: owner.cookie },
    });
    expect(readByOwner.statusCode).toBe(200);
  });

  it("refuse une image absente, invalide ou inconnue", async () => {
    server = createTestServer();
    const account = await registerAccount(server);
    const libraryId = await defaultLibraryId(server, account.cookie);
    const uploadUrl = `/api/libraries/${libraryId}/covers`;

    const missingImage = await server.app.inject({
      method: "POST",
      url: uploadUrl,
      headers: { cookie: account.cookie, "content-type": "application/json" },
      payload: {},
    });
    expect(missingImage.statusCode).toBe(400);
    expect(missingImage.json()).toEqual({ error: "Image de couverture manquante." });

    const invalidImage = await server.app.inject({
      method: "POST",
      url: uploadUrl,
      headers: { cookie: account.cookie, "content-type": "application/octet-stream" },
      payload: Buffer.from("pas une image"),
    });
    expect(invalidImage.statusCode).toBe(400);
    expect(invalidImage.json()).toEqual({
      error: "Format d'image non pris en charge. Utilisez JPEG, PNG, WebP ou GIF.",
    });

    const unknown = await server.app.inject({
      method: "GET",
      url: "/api/covers/uploads/inconnue",
      headers: { cookie: account.cookie },
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({ error: "Couverture introuvable." });

    const invalidId = await server.app.inject({
      method: "GET",
      url: "/api/covers/uploads/%20",
      headers: { cookie: account.cookie },
    });
    expect(invalidId.statusCode).toBe(400);
    expect(invalidId.json()).toEqual({ error: "id : Identifiant manquant." });
  });

  it("accepte une image de 1,5 Mo et refuse au-delà de 2 Mo", async () => {
    server = createTestServer();
    const account = await registerAccount(server);
    const libraryId = await defaultLibraryId(server, account.cookie);
    const uploadUrl = `/api/libraries/${libraryId}/covers`;

    const largeImage = Buffer.alloc(1_500_000, 0);
    uploadBytes.copy(largeImage);
    const accepted = await server.app.inject({
      method: "POST",
      url: uploadUrl,
      headers: { cookie: account.cookie, "content-type": "application/octet-stream" },
      payload: largeImage,
    });
    expect(accepted.statusCode).toBe(201);

    const tooLarge = Buffer.alloc(2_000_001, 0);
    uploadBytes.copy(tooLarge);
    const rejected = await server.app.inject({
      method: "POST",
      url: uploadUrl,
      headers: { cookie: account.cookie, "content-type": "application/octet-stream" },
      payload: tooLarge,
    });
    expect(rejected.statusCode).toBe(413);
  });
});
