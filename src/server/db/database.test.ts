import { mkdtempSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "./database.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("openDatabase", () => {
  it("ouvre une base en mémoire", () => {
    const db = openDatabase(":memory:");
    expect(db.prepare("SELECT 1 AS ok").get()).toEqual({ ok: 1 });
    db.close();
  });

  it("crée le dossier et le fichier pour une base sur disque", () => {
    const dir = mkdtempSync(join(tmpdir(), "mediatech-db-"));
    tempDirs.push(dir);
    const file = join(dir, "nested", "mediatech.sqlite");
    const db = openDatabase(file);
    db.exec("CREATE TABLE sample (id INTEGER PRIMARY KEY)");
    db.close();
    expect(existsSync(file)).toBe(true);
  });
});
