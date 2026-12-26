import type { Library } from "../../domain/types.js";
import type { SqliteDatabase } from "../db/database.js";

export interface LibrariesStore {
  listByOwner(ownerId: string): Library[];
  findByIdForOwner(id: string, ownerId: string): Library | null;
  insert(library: Library): void;
  rename(id: string, ownerId: string, name: string): boolean;
  delete(id: string, ownerId: string): boolean;
}

interface LibraryRow {
  id: string;
  owner_id: string;
  name: string;
  created_at: string;
}

const COLUMNS = "id, owner_id, name, created_at";

function rowToLibrary(row: LibraryRow): Library {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    createdAt: row.created_at,
  };
}

export class SqliteLibrariesRepository implements LibrariesStore {
  private readonly db: SqliteDatabase;

  constructor(db: SqliteDatabase) {
    this.db = db;
  }

  listByOwner(ownerId: string): Library[] {
    const rows = this.db
      .prepare(`SELECT ${COLUMNS} FROM libraries WHERE owner_id = ? ORDER BY created_at ASC, rowid ASC`)
      .all(ownerId) as LibraryRow[];
    return rows.map(rowToLibrary);
  }

  findByIdForOwner(id: string, ownerId: string): Library | null {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM libraries WHERE id = ? AND owner_id = ?`)
      .get(id, ownerId) as LibraryRow | undefined;
    return row ? rowToLibrary(row) : null;
  }

  insert(library: Library): void {
    this.db
      .prepare("INSERT INTO libraries (id, owner_id, name, created_at) VALUES (?, ?, ?, ?)")
      .run(library.id, library.ownerId, library.name, library.createdAt);
  }

  rename(id: string, ownerId: string, name: string): boolean {
    const result = this.db
      .prepare("UPDATE libraries SET name = ? WHERE id = ? AND owner_id = ?")
      .run(name, id, ownerId);
    return result.changes === 1;
  }

  delete(id: string, ownerId: string): boolean {
    const result = this.db
      .prepare("DELETE FROM libraries WHERE id = ? AND owner_id = ?")
      .run(id, ownerId);
    return result.changes === 1;
  }
}
