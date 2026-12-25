import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";

const tempDirs: string[] = [];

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
    const app = buildApp();
    await app.ready();
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
    await app.close();
  });

  it("sert le build statique quand il existe", async () => {
    const app = buildApp({ webDist: makeWebDir() });
    await app.ready();

    const index = await app.inject({ method: "GET", url: "/" });
    expect(index.statusCode).toBe(200);
    expect(index.body).toContain("Mediatech test");

    const asset = await app.inject({ method: "GET", url: "/asset.txt" });
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toBe("asset-ok");

    await app.close();
  });

  it("ignore un dossier statique absent", async () => {
    const app = buildApp({ webDist: join(tmpdir(), "mediatech-missing-" + Date.now()) });
    await app.ready();
    const response = await app.inject({ method: "GET", url: "/" });
    expect(response.statusCode).toBe(404);
    await app.close();
  });
});
