import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuildAppOptions } from "./app.js";
import type { AuthConfig } from "./auth.js";
import type { BooksStore } from "./books/repository.js";
import type { MetadataProvider } from "./metadata/provider.js";

const tempDirs: string[] = [];

const books: BooksStore = {
  list: () => [],
  findById: () => null,
  insert: () => {},
  update: () => {},
  delete: () => false,
};

const metadata: MetadataProvider = {
  search: async () => [],
};

const auth: AuthConfig = { username: "mediatech", password: "secret123" };
const authHeader = `Basic ${Buffer.from(`${auth.username}:${auth.password}`).toString("base64")}`;

function makeOptions(overrides: Partial<BuildAppOptions> = {}): BuildAppOptions {
  return {
    books,
    metadata,
    today: () => "2026-12-25",
    newId: () => "test-id",
    ...overrides,
  };
}

function makeApp(overrides: Partial<BuildAppOptions> = {}) {
  return buildApp(makeOptions(overrides));
}

function makeWebDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "mediatech-web-"));
  tempDirs.push(dir);
  writeFileSync(join(dir, "index.html"), "<!doctype html><h1>Mediatech test</h1>");
  writeFileSync(join(dir, "asset.txt"), "asset-ok");
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("buildApp", () => {
  it("expose un healthcheck", async () => {
    const app = makeApp();
    await app.ready();
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
    await app.close();
  });

  it("sert le build statique quand il existe", async () => {
    const app = makeApp({ webDist: makeWebDir() });
    await app.ready();

    const index = await app.inject({ method: "GET", url: "/" });
    expect(index.statusCode).toBe(200);
    expect(index.body).toContain("Mediatech test");

    const asset = await app.inject({ method: "GET", url: "/asset.txt" });
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toBe("asset-ok");

    const apiUnknown = await app.inject({ method: "GET", url: "/api/inconnue" });
    expect(apiUnknown.statusCode).toBe(404);
    expect(apiUnknown.json()).toEqual({ error: "Route API introuvable." });

    await app.close();
  });

  it("ignore un dossier statique absent", async () => {
    const app = makeApp({ webDist: join(tmpdir(), "mediatech-missing-" + Date.now()) });
    await app.ready();
    const response = await app.inject({ method: "GET", url: "/" });
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe("Page introuvable.");
    await app.close();
  });

  it("retourne une erreur JSON pour une route API inconnue", async () => {
    const app = makeApp();
    await app.ready();
    const response = await app.inject({ method: "GET", url: "/api/inconnue" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Route API introuvable." });
    await app.close();
  });

  it("retourne une erreur JSON pour un corps JSON malformé", async () => {
    const app = makeApp();
    await app.ready();
    const response = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { "content-type": "application/json" },
      payload: "{",
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "Requête invalide." });
    await app.close();
  });

  it("protège l'accès quand un mot de passe est configuré", async () => {
    const app = makeApp({ webDist: makeWebDir(), auth });
    await app.ready();

    const health = await app.inject({ method: "GET", url: "/api/health" });
    expect(health.statusCode).toBe(200);
    const healthWithQuery = await app.inject({ method: "GET", url: "/api/health?probe=1" });
    expect(healthWithQuery.statusCode).toBe(200);

    const apiWithoutAuth = await app.inject({ method: "GET", url: "/api/books" });
    expect(apiWithoutAuth.statusCode).toBe(401);
    expect(apiWithoutAuth.headers["www-authenticate"]).toContain("Basic realm=\"Mediatech\"");
    expect(apiWithoutAuth.json()).toEqual({ error: "Authentification requise." });

    const apiBadPassword = await app.inject({
      method: "GET",
      url: "/api/books",
      headers: { authorization: `Basic ${Buffer.from("mediatech:incorrect").toString("base64")}` },
    });
    expect(apiBadPassword.statusCode).toBe(401);
    const apiBearer = await app.inject({
      method: "GET",
      url: "/api/books",
      headers: { authorization: "Bearer token" },
    });
    expect(apiBearer.statusCode).toBe(401);

    const apiAuthorized = await app.inject({
      method: "GET",
      url: "/api/books",
      headers: { authorization: authHeader },
    });
    expect(apiAuthorized.statusCode).toBe(200);

    const rootWithoutAuth = await app.inject({ method: "GET", url: "/" });
    expect(rootWithoutAuth.statusCode).toBe(401);
    const rootAuthorized = await app.inject({
      method: "GET",
      url: "/",
      headers: { authorization: authHeader },
    });
    expect(rootAuthorized.statusCode).toBe(200);
    expect(rootAuthorized.body).toContain("Mediatech test");
    await app.close();
  });

  it("masque les erreurs internes", async () => {
    const app = makeApp({
      books: {
        ...books,
        list: () => {
          throw new Error("panne interne");
        },
      },
    });
    await app.ready();
    const response = await app.inject({ method: "GET", url: "/api/books" });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: "Erreur interne du serveur." });
    await app.close();
  });
});
