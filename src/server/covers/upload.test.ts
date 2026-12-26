import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { SqliteCoverUploadRepository } from "./repository.js";
import { CoverUploadError, CoverUploadService } from "./upload.js";

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

function setup(maxBytes?: number) {
  db = openDatabase(":memory:");
  migrate(db);
  db.prepare(
    "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('u1', 'albert@exemple.fr', 'Albert', 'hash', '2026-12-26T10:00:00.000Z')",
  ).run();
  db.prepare(
    "INSERT INTO libraries (id, owner_id, name, created_at) VALUES ('l1', 'u1', 'Mon carnet', '2026-12-26T10:00:00.000Z')",
  ).run();
  const repository = new SqliteCoverUploadRepository(db);
  const service = new CoverUploadService(repository, {
    now: () => new Date("2026-12-26T10:00:00.000Z"),
    newId: () => "upload-1",
    ...(maxBytes === undefined ? {} : { maxBytes }),
  });
  return { db, repository, service };
}

describe("CoverUploadService", () => {
  it("valide une image par sa signature et la stocke pour une bibliothèque", () => {
    const { repository, service } = setup();
    const record = service.store("l1", PNG);
    expect(record).toMatchObject({
      id: "upload-1",
      libraryId: "l1",
      contentType: "image/png",
      createdAt: "2026-12-26T10:00:00.000Z",
    });
    expect(record.data).toEqual(PNG);
    expect(service.find("upload-1")).toEqual(record);
    expect(repository.find("upload-1")).toEqual(record);
    expect(service.find("inconnue")).toBeNull();
  });

  it("détecte aussi le JPEG", () => {
    const { service } = setup();
    expect(service.store("l1", JPEG).contentType).toBe("image/jpeg");
  });

  it("refuse une image vide ou invalide", () => {
    const { service } = setup();
    expect(() => service.store("l1", Buffer.alloc(0))).toThrow(CoverUploadError);
    expect(() => service.store("l1", Buffer.from("pas une image"))).toThrow(
      "Format d'image non pris en charge. Utilisez JPEG, PNG, WebP ou GIF.",
    );
    expect(service.find("upload-1")).toBeNull();
  });

  it("refuse une image trop volumineuse", () => {
    const { service } = setup(4);
    expect(() => service.store("l1", Buffer.from([1, 2, 3, 4, 5]))).toThrow(
      "L'image est trop volumineuse.",
    );
    expect(service.find("upload-1")).toBeNull();
  });

  it("refuse un type de couverture invalide déjà présent en base", () => {
    const { db: database, repository } = setup();
    database
      .prepare(
        "INSERT INTO cover_uploads (id, library_id, content_type, data, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run("bad", "l1", "image/svg+xml", PNG, "2026-12-26T10:00:00.000Z");
    expect(() => repository.find("bad")).toThrow("Type de couverture invalide en base.");
  });
});
