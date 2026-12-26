import type { Location } from "../../domain/types.js";
import type { SqliteDatabase } from "../db/database.js";

export interface LocationsStore {
  list(libraryId: string): Location[];
  findById(libraryId: string, id: string): Location | null;
  insert(location: Location): void;
  rename(libraryId: string, id: string, name: string): boolean;
  delete(libraryId: string, id: string): boolean;
}

interface LocationRow {
  id: string;
  library_id: string;
  parent_id: string | null;
  level: string;
  name: string;
  created_at: string;
}

function rowToLocation(row: LocationRow): Location {
  if (row.level !== "building" && row.level !== "room" && row.level !== "shelf") {
    throw new Error("Niveau d'emplacement invalide en base.");
  }
  return {
    id: row.id,
    libraryId: row.library_id,
    parentId: row.parent_id,
    level: row.level,
    name: row.name,
    createdAt: row.created_at,
  };
}

export class SqliteLocationsRepository implements LocationsStore {
  private readonly db: SqliteDatabase;

  constructor(db: SqliteDatabase) {
    this.db = db;
  }

  list(libraryId: string): Location[] {
    const rows = this.db
      .prepare(
        "SELECT id, library_id, parent_id, level, name, created_at FROM locations WHERE library_id = ? ORDER BY created_at ASC, rowid ASC",
      )
      .all(libraryId) as LocationRow[];
    return rows.map(rowToLocation);
  }

  findById(libraryId: string, id: string): Location | null {
    const row = this.db
      .prepare(
        "SELECT id, library_id, parent_id, level, name, created_at FROM locations WHERE id = ? AND library_id = ?",
      )
      .get(id, libraryId) as LocationRow | undefined;
    return row ? rowToLocation(row) : null;
  }

  insert(location: Location): void {
    this.db
      .prepare(
        "INSERT INTO locations (id, library_id, parent_id, level, name, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(
        location.id,
        location.libraryId,
        location.parentId,
        location.level,
        location.name,
        location.createdAt,
      );
  }

  rename(libraryId: string, id: string, name: string): boolean {
    const result = this.db
      .prepare("UPDATE locations SET name = ? WHERE id = ? AND library_id = ?")
      .run(name, id, libraryId);
    return result.changes === 1;
  }

  delete(libraryId: string, id: string): boolean {
    const result = this.db
      .prepare("DELETE FROM locations WHERE id = ? AND library_id = ?")
      .run(id, libraryId);
    return result.changes === 1;
  }
}
