import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { AuthConfig } from "./auth.js";
import type { Library } from "../domain/types.js";
import {
  createTestServer,
  registerAccount,
  sessionCookie,
  type TestServer,
} from "../test/server.js";

const tempDirs: string[] = [];
let server: TestServer | null = null;

function makeWebDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "mediatech-web-"));
  tempDirs.push(dir);
  writeFileSync(join(dir, "index.html"), "<!doctype html><h1>Mediatech test</h1>");
  writeFileSync(join(dir, "asset.txt"), "asset-ok");
  return dir;
}

afterEach(async () => {
  await server?.close();
  server = null;
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("buildApp", () => {
  it("expose un healthcheck", async () => {
    server = createTestServer();
    const response = await server.app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("sert le build statique quand il existe", async () => {
    server = createTestServer({ webDist: makeWebDir() });
    await server.app.ready();

    const index = await server.app.inject({ method: "GET", url: "/" });
    expect(index.statusCode).toBe(200);
    expect(index.body).toContain("Mediatech test");

    const asset = await server.app.inject({ method: "GET", url: "/asset.txt" });
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toBe("asset-ok");

    const account = await registerAccount(server);
    const apiUnknown = await server.app.inject({
      method: "GET",
      url: "/api/inconnue",
      headers: { cookie: account.cookie },
    });
    expect(apiUnknown.statusCode).toBe(404);
    expect(apiUnknown.json()).toEqual({ error: "Route API introuvable." });
  });

  it("ignore un dossier statique absent", async () => {
    server = createTestServer({ webDist: join(tmpdir(), "mediatech-missing-" + Date.now()) });
    const response = await server.app.inject({ method: "GET", url: "/" });
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe("Page introuvable.");
  });

  it("retourne une erreur JSON pour une route API inconnue authentifiée", async () => {
    server = createTestServer();
    const account = await registerAccount(server);
    const response = await server.app.inject({
      method: "GET",
      url: "/api/inconnue",
      headers: { cookie: account.cookie },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Route API introuvable." });
  });

  it("retourne une erreur JSON pour un corps JSON malformé", async () => {
    server = createTestServer();
    const response = await server.app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { "content-type": "application/json" },
      payload: "{",
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "Requête invalide." });
  });

  it("combine la protection Basic Auth avec les comptes locaux", async () => {
    const auth: AuthConfig = { username: "mediatech", password: "secret123" };
    const authHeader = `Basic ${Buffer.from(`${auth.username}:${auth.password}`).toString("base64")}`;
    server = createTestServer({ webDist: makeWebDir(), auth });
    await server.app.ready();

    const health = await server.app.inject({ method: "GET", url: "/api/health" });
    expect(health.statusCode).toBe(200);
    const healthWithQuery = await server.app.inject({ method: "GET", url: "/api/health?probe=1" });
    expect(healthWithQuery.statusCode).toBe(200);

    const apiWithoutBasic = await server.app.inject({ method: "GET", url: "/api/libraries" });
    expect(apiWithoutBasic.statusCode).toBe(401);
    expect(apiWithoutBasic.headers["www-authenticate"]).toContain('Basic realm="Mediatech"');
    expect(apiWithoutBasic.json()).toEqual({ error: "Authentification requise." });

    const badPassword = await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { authorization: `Basic ${Buffer.from("mediatech:incorrect").toString("base64")}` },
    });
    expect(badPassword.statusCode).toBe(401);
    const bearer = await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { authorization: "Bearer token" },
    });
    expect(bearer.statusCode).toBe(401);

    const rootWithoutBasic = await server.app.inject({ method: "GET", url: "/" });
    expect(rootWithoutBasic.statusCode).toBe(401);
    const rootAuthorized = await server.app.inject({
      method: "GET",
      url: "/",
      headers: { authorization: authHeader },
    });
    expect(rootAuthorized.statusCode).toBe(200);
    expect(rootAuthorized.body).toContain("Mediatech test");

    const register = await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { authorization: authHeader },
      payload: { displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" },
    });
    expect(register.statusCode).toBe(201);
    const cookie = sessionCookie(register.headers["set-cookie"]);
    if (!cookie) throw new Error("Cookie attendu.");
    const librariesWithoutBasic = await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { cookie },
    });
    expect(librariesWithoutBasic.statusCode).toBe(401);
    expect(librariesWithoutBasic.headers["www-authenticate"]).toContain("Basic");
    const libraries = await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { authorization: authHeader, cookie },
    });
    expect(libraries.statusCode).toBe(200);
  });

  it("masque les erreurs internes", async () => {
    server = createTestServer();
    const account = await registerAccount(server);
    const libraries = await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { cookie: account.cookie },
    });
    const libraryId = (libraries.json() as Library[])[0]?.id;
    if (!libraryId) throw new Error("Bibliothèque attendue.");
    server.books.list = () => {
      throw new Error("panne interne");
    };
    const response = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${libraryId}/books`,
      headers: { cookie: account.cookie },
    });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: "Erreur interne du serveur." });
  });
});
