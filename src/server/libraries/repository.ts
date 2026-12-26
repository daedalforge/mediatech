import type { Library, LibraryRole } from "../../domain/types.js";
import type {
  InvitationForUser,
  LibraryInvitation,
  LibraryMember,
  LibrarySummary,
} from "../../shared/api.js";
import type { SqliteDatabase } from "../db/database.js";

export interface NewLibraryInvitation {
  readonly id: string;
  readonly libraryId: string;
  readonly email: string;
  readonly invitedBy: string;
  readonly createdAt: string;
}

export interface LibrariesStore {
  /** Bibliothèques possédées et partagées avec l'utilisateur. */
  listForUser(userId: string): LibrarySummary[];
  /** Bibliothèques dont l'utilisateur est propriétaire (contrôle des noms). */
  listOwnedBy(ownerId: string): Library[];
  findByIdForUser(id: string, userId: string): LibrarySummary | null;
  insert(library: Library): void;
  rename(id: string, ownerId: string, name: string): boolean;
  delete(id: string, ownerId: string): boolean;
  /** Désigne la bibliothèque par défaut de l'utilisateur ; false si elle ne lui est pas accessible. */
  setDefaultLibrary(userId: string, libraryId: string): boolean;
  listMembers(libraryId: string): LibraryMember[];
  listInvitations(libraryId: string): LibraryInvitation[];
  listInvitationsForEmail(email: string): InvitationForUser[];
  findInvitationById(id: string): LibraryInvitation | null;
  insertInvitation(invitation: NewLibraryInvitation): void;
  deleteInvitation(libraryId: string, invitationId: string): boolean;
  declineInvitationForEmail(invitationId: string, email: string): boolean;
  acceptInvitation(invitation: LibraryInvitation, userId: string, joinedAt: string): void;
  /** Retire un membre et supprime son suivi de lecture dans cette bibliothèque. */
  removeMember(libraryId: string, userId: string): boolean;
}

interface LibraryRow {
  id: string;
  owner_id: string;
  name: string;
  created_at: string;
}

interface LibrarySummaryRow extends LibraryRow {
  role: LibraryRole;
  owner_name: string;
  is_default: number;
}

interface MemberRow {
  user_id: string;
  display_name: string;
  role: LibraryRole;
  joined_at: string;
}

interface InvitationRow {
  id: string;
  library_id: string;
  email: string;
  created_at: string;
}

interface InvitationForUserRow {
  id: string;
  library_id: string;
  library_name: string;
  owner_name: string;
  created_at: string;
}

const SUMMARY_COLUMNS = `
  l.id, l.owner_id, l.name, l.created_at,
  lm.role AS role, u.display_name AS owner_name,
  CASE WHEN l.id = viewer.default_library_id THEN 1 ELSE 0 END AS is_default
`;

function rowToLibrary(row: LibraryRow): Library {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    createdAt: row.created_at,
  };
}

function rowToSummary(row: LibrarySummaryRow): LibrarySummary {
  return {
    ...rowToLibrary(row),
    role: row.role,
    ownerName: row.owner_name,
    isDefault: row.is_default === 1,
  };
}

function rowToInvitation(row: InvitationRow): LibraryInvitation {
  return {
    id: row.id,
    libraryId: row.library_id,
    email: row.email,
    createdAt: row.created_at,
  };
}

export class SqliteLibrariesRepository implements LibrariesStore {
  private readonly db: SqliteDatabase;

  constructor(db: SqliteDatabase) {
    this.db = db;
  }

  listForUser(userId: string): LibrarySummary[] {
    const rows = this.db
      .prepare(
        `SELECT ${SUMMARY_COLUMNS}
         FROM libraries l
         JOIN library_members lm ON lm.library_id = l.id AND lm.user_id = ?
         JOIN users u ON u.id = l.owner_id
         JOIN users viewer ON viewer.id = lm.user_id
         ORDER BY CASE lm.role WHEN 'owner' THEN 0 ELSE 1 END, l.created_at ASC, l.rowid ASC`,
      )
      .all(userId) as LibrarySummaryRow[];
    return rows.map(rowToSummary);
  }

  listOwnedBy(ownerId: string): Library[] {
    const rows = this.db
      .prepare("SELECT id, owner_id, name, created_at FROM libraries WHERE owner_id = ? ORDER BY created_at ASC, rowid ASC")
      .all(ownerId) as LibraryRow[];
    return rows.map(rowToLibrary);
  }

  findByIdForUser(id: string, userId: string): LibrarySummary | null {
    const row = this.db
      .prepare(
        `SELECT ${SUMMARY_COLUMNS}
         FROM libraries l
         JOIN library_members lm ON lm.library_id = l.id AND lm.user_id = ?
         JOIN users u ON u.id = l.owner_id
         JOIN users viewer ON viewer.id = lm.user_id
         WHERE l.id = ?`,
      )
      .get(userId, id) as LibrarySummaryRow | undefined;
    return row ? rowToSummary(row) : null;
  }

  insert(library: Library): void {
    const run = this.db.transaction((value: Library): void => {
      this.db
        .prepare("INSERT INTO libraries (id, owner_id, name, created_at) VALUES (?, ?, ?, ?)")
        .run(value.id, value.ownerId, value.name, value.createdAt);
      this.db
        .prepare(
          "INSERT INTO library_members (library_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)",
        )
        .run(value.id, value.ownerId, value.createdAt);
      this.db
        .prepare(
          "UPDATE users SET default_library_id = ? WHERE id = ? AND default_library_id IS NULL",
        )
        .run(value.id, value.ownerId);
    });
    run(library);
  }

  rename(id: string, ownerId: string, name: string): boolean {
    const result = this.db
      .prepare("UPDATE libraries SET name = ? WHERE id = ? AND owner_id = ?")
      .run(name, id, ownerId);
    return result.changes === 1;
  }

  delete(id: string, ownerId: string): boolean {
    const run = this.db.transaction((libraryId: string, owner: string): boolean => {
      const affected = this.db
        .prepare("SELECT id FROM users WHERE default_library_id = ?")
        .all(libraryId) as Array<{ id: string }>;
      const result = this.db
        .prepare("DELETE FROM libraries WHERE id = ? AND owner_id = ?")
        .run(libraryId, owner);
      if (result.changes !== 1) return false;
      const updateDefault = this.db.prepare(
        "UPDATE users SET default_library_id = ? WHERE id = ?",
      );
      for (const user of affected) {
        updateDefault.run(this.nextDefaultLibraryIdFor(user.id), user.id);
      }
      return true;
    });
    return run(id, ownerId);
  }

  setDefaultLibrary(userId: string, libraryId: string): boolean {
    const result = this.db
      .prepare(
        `UPDATE users SET default_library_id = ?
         WHERE id = ?
           AND EXISTS (
             SELECT 1 FROM library_members WHERE library_id = ? AND user_id = ?
           )`,
      )
      .run(libraryId, userId, libraryId, userId);
    return result.changes === 1;
  }

  listMembers(libraryId: string): LibraryMember[] {
    const rows = this.db
      .prepare(
        `SELECT lm.user_id, u.display_name, lm.role, lm.joined_at
         FROM library_members lm
         JOIN users u ON u.id = lm.user_id
         WHERE lm.library_id = ?
         ORDER BY CASE lm.role WHEN 'owner' THEN 0 ELSE 1 END, lm.joined_at ASC, u.display_name ASC`,
      )
      .all(libraryId) as MemberRow[];
    return rows.map((row) => ({
      userId: row.user_id,
      displayName: row.display_name,
      role: row.role,
      joinedAt: row.joined_at,
    }));
  }

  listInvitations(libraryId: string): LibraryInvitation[] {
    const rows = this.db
      .prepare(
        "SELECT id, library_id, email, created_at FROM library_invitations WHERE library_id = ? ORDER BY created_at ASC, rowid ASC",
      )
      .all(libraryId) as InvitationRow[];
    return rows.map(rowToInvitation);
  }

  listInvitationsForEmail(email: string): InvitationForUser[] {
    const rows = this.db
      .prepare(
        `SELECT i.id, i.library_id, l.name AS library_name, u.display_name AS owner_name, i.created_at
         FROM library_invitations i
         JOIN libraries l ON l.id = i.library_id
         JOIN users u ON u.id = l.owner_id
         WHERE i.email = ?
         ORDER BY i.created_at ASC, i.rowid ASC`,
      )
      .all(email) as InvitationForUserRow[];
    return rows.map((row) => ({
      id: row.id,
      libraryId: row.library_id,
      libraryName: row.library_name,
      ownerName: row.owner_name,
      createdAt: row.created_at,
    }));
  }

  findInvitationById(id: string): LibraryInvitation | null {
    const row = this.db
      .prepare("SELECT id, library_id, email, created_at FROM library_invitations WHERE id = ?")
      .get(id) as InvitationRow | undefined;
    return row ? rowToInvitation(row) : null;
  }

  insertInvitation(invitation: NewLibraryInvitation): void {
    this.db
      .prepare(
        "INSERT INTO library_invitations (id, library_id, email, invited_by, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(invitation.id, invitation.libraryId, invitation.email, invitation.invitedBy, invitation.createdAt);
  }

  deleteInvitation(libraryId: string, invitationId: string): boolean {
    const result = this.db
      .prepare("DELETE FROM library_invitations WHERE id = ? AND library_id = ?")
      .run(invitationId, libraryId);
    return result.changes === 1;
  }

  declineInvitationForEmail(invitationId: string, email: string): boolean {
    const result = this.db
      .prepare("DELETE FROM library_invitations WHERE id = ? AND email = ?")
      .run(invitationId, email);
    return result.changes === 1;
  }

  acceptInvitation(invitation: LibraryInvitation, userId: string, joinedAt: string): void {
    const run = this.db.transaction((): void => {
      this.db
        .prepare(
          "INSERT OR IGNORE INTO library_members (library_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)",
        )
        .run(invitation.libraryId, userId, joinedAt);
      this.db
        .prepare(
          "UPDATE users SET default_library_id = ? WHERE id = ? AND default_library_id IS NULL",
        )
        .run(invitation.libraryId, userId);
      this.db
        .prepare("DELETE FROM library_invitations WHERE id = ?")
        .run(invitation.id);
    });
    run();
  }

  removeMember(libraryId: string, userId: string): boolean {
    const run = this.db.transaction((): boolean => {
      const previous = this.db
        .prepare("SELECT default_library_id FROM users WHERE id = ?")
        .get(userId) as { default_library_id: string | null } | undefined;
      const deleted = this.db
        .prepare("DELETE FROM library_members WHERE library_id = ? AND user_id = ? AND role = 'member'")
        .run(libraryId, userId);
      if (deleted.changes !== 1) return false;
      this.db
        .prepare(
          "DELETE FROM book_reads WHERE user_id = ? AND book_id IN (SELECT id FROM books WHERE library_id = ?)",
        )
        .run(userId, libraryId);
      if (previous?.default_library_id === libraryId) {
        this.db
          .prepare("UPDATE users SET default_library_id = ? WHERE id = ?")
          .run(this.nextDefaultLibraryIdFor(userId), userId);
      }
      return true;
    });
    return run();
  }

  /** Première bibliothèque accessible à l'utilisateur, dans l'ordre de la liste. */
  private nextDefaultLibraryIdFor(userId: string): string | null {
    const row = this.db
      .prepare(
        `SELECT l.id
         FROM libraries l
         JOIN library_members lm ON lm.library_id = l.id AND lm.user_id = ?
         ORDER BY CASE lm.role WHEN 'owner' THEN 0 ELSE 1 END, l.created_at ASC, l.rowid ASC
         LIMIT 1`,
      )
      .get(userId) as { id: string } | undefined;
    return row?.id ?? null;
  }
}
