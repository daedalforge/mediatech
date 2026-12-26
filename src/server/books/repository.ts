import { isBookType, isRating, isReadingStatus, normalizeTags } from "../../domain/library.js";
import type { Book, Rating } from "../../domain/types.js";
import type { SqliteDatabase } from "../db/database.js";

export interface BooksStore {
  list(libraryId: string): Book[];
  findById(libraryId: string, id: string): Book | null;
  insert(book: Book): void;
  update(book: Book): void;
  delete(libraryId: string, id: string): boolean;
}

interface BookRow {
  id: string;
  library_id: string | null;
  title: string;
  author: string;
  isbn: string | null;
  type: string;
  status: string;
  rating: number | null;
  review: string | null;
  description: string | null;
  tags: string;
  cover: string | null;
  added_on: string;
  started_on: string | null;
  finished_on: string | null;
}

const COLUMNS = "id, library_id, title, author, isbn, type, status, rating, review, description, tags, cover, added_on, started_on, finished_on";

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
  if (!isBookType(row.type) || !isReadingStatus(row.status) || typeof row.library_id !== "string") {
    throw new Error("Type, statut ou bibliothèque invalide en base.");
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
    type: row.type,
    status: row.status,
    rating,
    review: row.review,
    description: row.description,
    tags: parseTags(row.tags),
    cover: row.cover,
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

  list(libraryId: string): Book[] {
    const rows = this.db
      .prepare(`SELECT ${COLUMNS} FROM books WHERE library_id = ? ORDER BY rowid DESC`)
      .all(libraryId) as BookRow[];
    return rows.map(rowToBook);
  }

  findById(libraryId: string, id: string): Book | null {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM books WHERE id = ? AND library_id = ?`)
      .get(id, libraryId) as BookRow | undefined;
    return row ? rowToBook(row) : null;
  }

  insert(book: Book): void {
    this.db
      .prepare(
        "INSERT INTO books (id, library_id, title, author, isbn, type, status, rating, review, description, tags, cover, added_on, started_on, finished_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        book.id,
        book.libraryId,
        book.title,
        book.author,
        book.isbn,
        book.type,
        book.status,
        book.rating,
        book.review,
        book.description,
        JSON.stringify(book.tags),
        book.cover,
        book.addedOn,
        book.startedOn,
        book.finishedOn,
      );
  }

  update(book: Book): void {
    this.db
      .prepare(
        "UPDATE books SET title = ?, author = ?, isbn = ?, type = ?, status = ?, rating = ?, review = ?, description = ?, tags = ?, cover = ?, added_on = ?, started_on = ?, finished_on = ? WHERE id = ? AND library_id = ?",
      )
      .run(
        book.title,
        book.author,
        book.isbn,
        book.type,
        book.status,
        book.rating,
        book.review,
        book.description,
        JSON.stringify(book.tags),
        book.cover,
        book.addedOn,
        book.startedOn,
        book.finishedOn,
        book.id,
        book.libraryId,
      );
  }

  delete(libraryId: string, id: string): boolean {
    const result = this.db
      .prepare("DELETE FROM books WHERE id = ? AND library_id = ?")
      .run(id, libraryId);
    return result.changes === 1;
  }
}
