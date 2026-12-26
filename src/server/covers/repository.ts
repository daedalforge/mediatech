import type { SqliteDatabase } from "../db/database.js";

export type CoverCacheStatus = "found" | "missing";

export interface CoverCacheRecord {
  readonly isbn: string;
  readonly status: CoverCacheStatus;
  readonly contentType: string | null;
  readonly data: Buffer | null;
  readonly source: string | null;
  readonly fetchedAt: string;
}

export interface CoverCacheStore {
  find(isbn: string): CoverCacheRecord | null;
  save(record: CoverCacheRecord): void;
}

interface CoverCacheRow {
  isbn: string;
  status: string;
  content_type: string | null;
  data: Buffer | null;
  source: string | null;
  fetched_at: string;
}

function rowToRecord(row: CoverCacheRow): CoverCacheRecord {
  if (row.status !== "found" && row.status !== "missing") {
    throw new Error("Statut de couverture invalide en base.");
  }
  return {
    isbn: row.isbn,
    status: row.status,
    contentType: row.content_type,
    data: row.data,
    source: row.source,
    fetchedAt: row.fetched_at,
  };
}

export class SqliteCoverCacheRepository implements CoverCacheStore {
  private readonly db: SqliteDatabase;

  constructor(db: SqliteDatabase) {
    this.db = db;
  }

  find(isbn: string): CoverCacheRecord | null {
    const row = this.db
      .prepare(
        "SELECT isbn, status, content_type, data, source, fetched_at FROM cover_cache WHERE isbn = ?",
      )
      .get(isbn) as CoverCacheRow | undefined;
    return row ? rowToRecord(row) : null;
  }

  save(record: CoverCacheRecord): void {
    this.db
      .prepare(
        `INSERT INTO cover_cache (isbn, status, content_type, data, source, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(isbn) DO UPDATE SET
           status = excluded.status,
           content_type = excluded.content_type,
           data = excluded.data,
           source = excluded.source,
           fetched_at = excluded.fetched_at`,
      )
      .run(
        record.isbn,
        record.status,
        record.contentType,
        record.data,
        record.source,
        record.fetchedAt,
      );
  }
}
