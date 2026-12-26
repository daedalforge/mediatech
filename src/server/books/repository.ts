import { isRating, isReadingStatus, normalizeTags } from "../../domain/library.js";
import {
  MAX_BOOK_TAGS,
  type BookEnrichmentPatch,
  type EnrichableBook,
} from "../../domain/enrichment.js";
import type { Book, Rating } from "../../domain/types.js";
import type { SqliteDatabase } from "../db/database.js";

export interface BooksStore {
  list(libraryId: string, userId: string): Book[];
  findById(libraryId: string, id: string, userId: string): Book | null;
  insert(book: Book, userId: string): void;
  update(book: Book, userId: string): void;
  delete(libraryId: string, id: string): boolean;
  /** Livres existants dont les métadonnées n'ont pas encore été reprises. */
  listEnrichmentCandidates(): EnrichableBook[];
  /** Complète les champs partagés d'un livre et/ou marque sa reprise comme faite. */
  saveEnrichment(id: string, patch: BookEnrichmentPatch | null, checkedAt: string | null): void;
}

interface BookRow {
  id: string;
  library_id: string | null;
  title: string;
  author: string;
  isbn: string | null;
  status: string;
  rating: number | null;
  review: string | null;
  description: string | null;
  tags: string;
  cover: string | null;
  location_id: string | null;
  added_on: string;
  started_on: string | null;
  finished_on: string | null;
}

interface EnrichmentRow {
  id: string;
  author: string;
  isbn: string | null;
  description: string | null;
  tags: string;
  cover: string | null;
}

const BOOK_COLUMNS = "b.id, b.library_id, b.title, b.author, b.isbn, b.description, b.tags, b.cover, b.location_id, b.added_on";
const READ_COLUMNS = "COALESCE(br.status, 'to-read') AS status, br.rating AS rating, br.review AS review, br.started_on AS started_on, br.finished_on AS finished_on";
const SELECT_COLUMNS = `${BOOK_COLUMNS}, ${READ_COLUMNS}`;

function parseTags(raw: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Tags invalides en base.");
  }
  if (!Array.isArray(parsed) || parsed.some((tag) => typeof tag !== "string")) {
    throw new Error("Tags invalides en base.");
  }
  return normalizeTags(parsed as string[]);
}

function rowToBook(row: BookRow): Book {
  if (!isReadingStatus(row.status) || typeof row.library_id !== "string") {
    throw new Error("Statut ou bibliothèque invalide en base.");
  }
  let rating: Rating | null = null;
  if (row.rating !== null) {
    if (!isRating(row.rating)) throw new Error("Note invalide en base.");
    rating = row.rating;
  }
  return {
    id: row.id,
    libraryId: row.library_id,
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    status: row.status,
    rating,
    review: row.review,
    description: row.description,
    tags: parseTags(row.tags),
    cover: row.cover,
    locationId: row.location_id,
    addedOn: row.added_on,
    startedOn: row.started_on,
    finishedOn: row.finished_on,
  };
}

export class SqliteBooksRepository implements BooksStore {
  private readonly db: SqliteDatabase;

  constructor(db: SqliteDatabase) {
    this.db = db;
  }

  list(libraryId: string, userId: string): Book[] {
    const rows = this.db
      .prepare(
        `SELECT ${SELECT_COLUMNS}
         FROM books b
         LEFT JOIN book_reads br ON br.book_id = b.id AND br.user_id = ?
         WHERE b.library_id = ?
         ORDER BY b.rowid DESC`,
      )
      .all(userId, libraryId) as BookRow[];
    return rows.map(rowToBook);
  }

  findById(libraryId: string, id: string, userId: string): Book | null {
    const row = this.db
      .prepare(
        `SELECT ${SELECT_COLUMNS}
         FROM books b
         LEFT JOIN book_reads br ON br.book_id = b.id AND br.user_id = ?
         WHERE b.id = ? AND b.library_id = ?`,
      )
      .get(userId, id, libraryId) as BookRow | undefined;
    return row ? rowToBook(row) : null;
  }

  insert(book: Book, userId: string): void {
    const run = this.db.transaction((value: Book, readerId: string): void => {
      this.db
        .prepare(
          // La colonne historique `type` n'est plus lue par le domaine ; on y écrit `other`
          // pour satisfaire l'ancienne contrainte NOT NULL.
          "INSERT INTO books (id, library_id, title, author, isbn, type, status, rating, review, description, tags, cover, location_id, added_on, started_on, finished_on, enrichment_checked_at) VALUES (?, ?, ?, ?, ?, 'other', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
        )
        .run(
          value.id,
          value.libraryId,
          value.title,
          value.author,
          value.isbn,
          value.status,
          value.rating,
          value.review,
          value.description,
          JSON.stringify(value.tags),
          value.cover,
          value.locationId,
          value.addedOn,
          value.startedOn,
          value.finishedOn,
        );
      this.upsertRead(value, readerId);
    });
    run(book, userId);
  }

  update(book: Book, userId: string): void {
    const run = this.db.transaction((value: Book, readerId: string): void => {
      this.db
        .prepare(
          "UPDATE books SET title = ?, author = ?, isbn = ?, description = ?, tags = ?, cover = ?, location_id = ?, added_on = ? WHERE id = ? AND library_id = ?",
        )
        .run(
          value.title,
          value.author,
          value.isbn,
          value.description,
          JSON.stringify(value.tags),
          value.cover,
          value.locationId,
          value.addedOn,
          value.id,
          value.libraryId,
        );
      this.upsertRead(value, readerId);
    });
    run(book, userId);
  }

  private upsertRead(book: Book, userId: string): void {
    this.db
      .prepare(
        `INSERT INTO book_reads (book_id, user_id, status, started_on, finished_on, rating, review)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(book_id, user_id) DO UPDATE SET
           status = excluded.status,
           started_on = excluded.started_on,
           finished_on = excluded.finished_on,
           rating = excluded.rating,
           review = excluded.review`,
      )
      .run(
        book.id,
        userId,
        book.status,
        book.startedOn,
        book.finishedOn,
        book.rating,
        book.review,
      );
  }

  delete(libraryId: string, id: string): boolean {
    const result = this.db
      .prepare("DELETE FROM books WHERE id = ? AND library_id = ?")
      .run(id, libraryId);
    return result.changes === 1;
  }

  listEnrichmentCandidates(): EnrichableBook[] {
    const rows = this.db
      .prepare(
        `SELECT id, author, isbn, description, tags, cover
         FROM books
         WHERE isbn IS NOT NULL AND TRIM(isbn) <> '' AND enrichment_checked_at IS NULL
         ORDER BY rowid ASC`,
      )
      .all() as EnrichmentRow[];
    return rows.map((row) => ({
      id: row.id,
      author: row.author,
      isbn: row.isbn,
      description: row.description,
      tags: parseTags(row.tags),
      cover: row.cover,
    }));
  }

  saveEnrichment(
    id: string,
    patch: BookEnrichmentPatch | null,
    checkedAt: string | null,
  ): void {
    if (patch === null && checkedAt === null) return;
    const current = this.db
      .prepare("SELECT author, description, tags, cover FROM books WHERE id = ?")
      .get(id) as
      | { author: string; description: string | null; tags: string; cover: string | null }
      | undefined;
    if (!current) return;

    const author =
      patch?.author !== undefined && current.author.trim() === "" ? patch.author : null;
    const description =
      patch?.description !== undefined &&
      (current.description === null || current.description.trim() === "")
        ? patch.description
        : null;
    const cover =
      patch?.cover !== undefined && (current.cover === null || current.cover.trim() === "")
        ? patch.cover
        : null;
    let tags: string | null = null;
    if (patch?.tags !== undefined) {
      const currentTags = parseTags(current.tags);
      const merged = normalizeTags([...currentTags, ...patch.tags]).slice(0, MAX_BOOK_TAGS);
      if (
        merged.length !== currentTags.length ||
        merged.some((tag, index) => tag !== currentTags[index])
      ) {
        tags = JSON.stringify(merged);
      }
    }
    this.db
      .prepare(
        `UPDATE books
         SET author = COALESCE(?, author),
             description = COALESCE(?, description),
             tags = COALESCE(?, tags),
             cover = COALESCE(?, cover),
             enrichment_checked_at = COALESCE(?, enrichment_checked_at)
         WHERE id = ?`,
      )
      .run(
        author,
        description,
        tags,
        cover,
        checkedAt,
        id,
      );
  }
}
