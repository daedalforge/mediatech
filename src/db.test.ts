import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const dir = mkdtempSync(join(tmpdir(), "mediatech-test-"));
process.env["MEDIATECH_DB"] = join(dir, "test.db");

test("getDb creates schema and round-trips a user", async (t) => {
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const { getDb } = await import("./db.js");
  const db = getDb();

  db.prepare(
    "INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
  ).run("u1", "a@b.c", "hash", new Date().toISOString());

  const row = db
    .prepare("SELECT email FROM users WHERE id = ?")
    .get("u1") as { email: string } | undefined;
  assert.equal(row?.email, "a@b.c");
});