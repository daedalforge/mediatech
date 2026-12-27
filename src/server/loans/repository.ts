import { isLoanDirection } from "../../domain/loans.js";
import type { Loan } from "../../domain/types.js";
import type { SqliteDatabase } from "../db/database.js";

export interface LoansStore {
  listByLibrary(libraryId: string): Loan[];
  listByBook(libraryId: string, bookId: string): Loan[];
  findById(libraryId: string, bookId: string, id: string): Loan | null;
  findActiveByBook(libraryId: string, bookId: string): Loan | null;
  insert(loan: Loan): void;
  update(loan: Loan): void;
  delete(libraryId: string, bookId: string, id: string): boolean;
}

interface LoanRow {
  id: string;
  book_id: string;
  direction: string;
  counterparty: string;
  loaned_on: string;
  due_on: string | null;
  returned_on: string | null;
}

const LOAN_COLUMNS =
  "l.id, l.book_id, l.direction, l.counterparty, l.loaned_on, l.due_on, l.returned_on";

function rowToLoan(row: LoanRow): Loan {
  if (!isLoanDirection(row.direction)) throw new Error("Sens de prêt invalide en base.");
  return {
    id: row.id,
    bookId: row.book_id,
    direction: row.direction,
    counterparty: row.counterparty,
    loanedOn: row.loaned_on,
    dueOn: row.due_on,
    returnedOn: row.returned_on,
  };
}

export class SqliteLoansRepository implements LoansStore {
  private readonly db: SqliteDatabase;

  constructor(db: SqliteDatabase) {
    this.db = db;
  }

  listByLibrary(libraryId: string): Loan[] {
    const rows = this.db
      .prepare(
        `SELECT ${LOAN_COLUMNS}
         FROM book_loans l
         JOIN books b ON b.id = l.book_id
         WHERE b.library_id = ?
         ORDER BY l.loaned_on DESC, l.rowid DESC`,
      )
      .all(libraryId) as LoanRow[];
    return rows.map(rowToLoan);
  }

  listByBook(libraryId: string, bookId: string): Loan[] {
    const rows = this.db
      .prepare(
        `SELECT ${LOAN_COLUMNS}
         FROM book_loans l
         JOIN books b ON b.id = l.book_id
         WHERE b.library_id = ? AND l.book_id = ?
         ORDER BY l.loaned_on DESC, l.rowid DESC`,
      )
      .all(libraryId, bookId) as LoanRow[];
    return rows.map(rowToLoan);
  }

  findById(libraryId: string, bookId: string, id: string): Loan | null {
    const row = this.db
      .prepare(
        `SELECT ${LOAN_COLUMNS}
         FROM book_loans l
         JOIN books b ON b.id = l.book_id
         WHERE b.library_id = ? AND l.book_id = ? AND l.id = ?`,
      )
      .get(libraryId, bookId, id) as LoanRow | undefined;
    return row ? rowToLoan(row) : null;
  }

  findActiveByBook(libraryId: string, bookId: string): Loan | null {
    const row = this.db
      .prepare(
        `SELECT ${LOAN_COLUMNS}
         FROM book_loans l
         JOIN books b ON b.id = l.book_id
         WHERE b.library_id = ? AND l.book_id = ? AND l.returned_on IS NULL`,
      )
      .get(libraryId, bookId) as LoanRow | undefined;
    return row ? rowToLoan(row) : null;
  }

  insert(loan: Loan): void {
    this.db
      .prepare(
        "INSERT INTO book_loans (id, book_id, direction, counterparty, loaned_on, due_on, returned_on) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        loan.id,
        loan.bookId,
        loan.direction,
        loan.counterparty,
        loan.loanedOn,
        loan.dueOn,
        loan.returnedOn,
      );
  }

  update(loan: Loan): void {
    this.db
      .prepare(
        "UPDATE book_loans SET direction = ?, counterparty = ?, loaned_on = ?, due_on = ?, returned_on = ? WHERE id = ? AND book_id = ?",
      )
      .run(
        loan.direction,
        loan.counterparty,
        loan.loanedOn,
        loan.dueOn,
        loan.returnedOn,
        loan.id,
        loan.bookId,
      );
  }

  delete(libraryId: string, bookId: string, id: string): boolean {
    const result = this.db
      .prepare(
        `DELETE FROM book_loans
         WHERE id = ? AND book_id = ?
           AND EXISTS (SELECT 1 FROM books b WHERE b.id = book_loans.book_id AND b.library_id = ?)`,
      )
      .run(id, bookId, libraryId);
    return result.changes === 1;
  }
}
