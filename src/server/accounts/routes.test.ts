import { afterEach, describe, expect, it } from "vitest";
import { createTestServer, sessionCookie, type TestServer } from "../../test/server.js";
import { SESSION_TTL_SECONDS } from "./sessions.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

function rawSetCookie(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

describe("API /api/auth", () => {
  it("inscrit un compte, ouvre une session et crée sa bibliothèque par défaut", async () => {
    server = createTestServer();
    const response = await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        displayName: "  Albert   Camus ",
        email: " Albert@Exemple.FR ",
        password: "mot-de-passe-solide",
      },
    });
    expect(response.statusCode).toBe(201);
    const body = response.json() as { user: Record<string, unknown> };
    expect(body).toEqual({
      user: {
        id: "id-1",
        displayName: "Albert Camus",
        email: "albert@exemple.fr",
        createdAt: "2026-12-26T10:00:00.000Z",
      },
    });
    expect(response.body).not.toContain("mot-de-passe-solide");
    const setCookie = rawSetCookie(response.headers["set-cookie"]);
    expect(setCookie).toContain("mediatech_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).not.toContain("Secure");

    const cookie = sessionCookie(response.headers["set-cookie"]);
    if (!cookie) throw new Error("Cookie attendu.");
    const me = await server.app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toEqual(body);
    expect(me.headers["cache-control"]).toBe("no-store");

    const libraries = await server.app.inject({ method: "GET", url: "/api/libraries", headers: { cookie } });
    expect(libraries.statusCode).toBe(200);
    expect(libraries.json()).toMatchObject([{ ownerId: "id-1", name: "Mon carnet" }]);
  });

  it("marque le cookie Secure quand le serveur est configuré pour HTTPS", async () => {
    server = createTestServer({ secureCookies: true });
    const response = await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" },
    });
    expect(rawSetCookie(response.headers["set-cookie"])).toContain("Secure");
  });

  it("refuse les inscriptions invalides et les doublons d'email", async () => {
    server = createTestServer();
    const valid = { displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" };
    await server.app.inject({ method: "POST", url: "/api/auth/register", payload: valid });

    const invalidPayloads: ReadonlyArray<Record<string, unknown>> = [
      {},
      { displayName: " ", email: "albert@exemple.fr", password: "mot-de-passe" },
      { displayName: "Albert", email: "pas-un-email", password: "mot-de-passe" },
      { displayName: "Albert", email: "a@exemple.fr", password: "court" },
      { displayName: "Albert", email: "a@exemple.fr", password: "        " },
      { displayName: "Albert", email: "a@exemple.fr", password: "mot-de-passe", admin: true },
      { displayName: "x".repeat(81), email: "a@exemple.fr", password: "mot-de-passe" },
    ];
    for (const payload of invalidPayloads) {
      const response = await server.app.inject({ method: "POST", url: "/api/auth/register", payload });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error: expect.any(String) });
    }

    const duplicate = await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { ...valid, email: "ALBERT@exemple.fr" },
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json()).toEqual({ error: "Un compte existe déjà avec cette adresse e-mail." });
  });

  it("connecte avec les bons identifiants et refuse les mauvais", async () => {
    server = createTestServer();
    await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" },
    });

    const wrongPassword = await server.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "albert@exemple.fr", password: "incorrect" },
    });
    expect(wrongPassword.statusCode).toBe(401);
    expect(wrongPassword.json()).toEqual({ error: "Email ou mot de passe incorrect." });

    const unknown = await server.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "absent@exemple.fr", password: "mot-de-passe" },
    });
    expect(unknown.statusCode).toBe(401);
    expect(unknown.json()).toEqual({ error: "Email ou mot de passe incorrect." });

    const invalid = await server.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "pas-un-email", password: "mot-de-passe" },
    });
    expect(invalid.statusCode).toBe(400);

    const ok = await server.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: " ALBERT@exemple.fr ", password: "mot-de-passe" },
    });
    expect(ok.statusCode).toBe(200);
    expect((ok.json() as { user: { email: string } }).user.email).toBe("albert@exemple.fr");
    const cookie = sessionCookie(ok.headers["set-cookie"]);
    if (!cookie) throw new Error("Cookie attendu.");
    const me = await server.app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.statusCode).toBe(200);
    expect((me.json() as { user: { displayName: string } }).user.displayName).toBe("Albert");
  });

  it("déconnecte, invalide la session et efface le cookie", async () => {
    server = createTestServer();
    const registered = await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" },
    });
    const cookie = sessionCookie(registered.headers["set-cookie"]);
    if (!cookie) throw new Error("Cookie attendu.");
    const logout = await server.app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie },
    });
    expect(logout.statusCode).toBe(204);
    expect(rawSetCookie(logout.headers["set-cookie"])).toContain("Max-Age=0");
    const me = await server.app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.statusCode).toBe(401);

    const anonymousLogout = await server.app.inject({ method: "POST", url: "/api/auth/logout" });
    expect(anonymousLogout.statusCode).toBe(204);
  });

  it("protège les routes API et nettoie un cookie invalide", async () => {
    server = createTestServer();
    for (const url of ["/api/auth/me", "/api/libraries", "/api/metadata/search?q=Dune", "/api/inconnue"]) {
      const response = await server.app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({ error: "Authentification requise." });
      expect(response.headers["cache-control"]).toBe("no-store");
    }
    const stale = await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { cookie: "mediatech_session=jeton-invalide" },
    });
    expect(stale.statusCode).toBe(401);
    expect(rawSetCookie(stale.headers["set-cookie"])).toContain("Max-Age=0");

    const health = await server.app.inject({ method: "GET", url: "/api/health" });
    expect(health.statusCode).toBe(200);
  });

  it("refuse une session expirée", async () => {
    let now = new Date("2026-12-26T10:00:00.000Z");
    server = createTestServer({ now: () => now });
    const response = await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" },
    });
    const cookie = sessionCookie(response.headers["set-cookie"]);
    if (!cookie) throw new Error("Cookie attendu.");
    now = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000 + 1);
    const me = await server.app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.statusCode).toBe(401);
  });
});
