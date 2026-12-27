import { afterEach, describe, expect, it } from "vitest";
import { createLoan } from "../../domain/loans.js";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { SqliteLoansRepository } from "./repository.js";

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function setup(): { repository: SqliteLoansRepository; database: SqliteDatabase } {
  db = openDatabase(":memory:");
  migrate(db);
  db.prepare(
    "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('u1', 'a@exemple.fr', 'Albert', 'hash', '2026-12-26T10:00:00.000Z')",
  ).run();
  db.prepare(
    "INSERT INTO libraries (id, owner_id, name, created_at) VALUES ('l1', 'u1', 'Romans', '2026-12-26T10:00:00.000Z')",
  ).run();
  db.prepare(
    "INSERT INTO libraries (id, owner_id, name, created_at) VALUES ('l2', 'u1', 'BD', '2026-12-26T10:00:00.000Z')",
  ).run();
  const insertBook = db.prepare(
    "INSERT INTO books (id, library_id, title, author, type, status, tags, added_on) VALUES (?, ?, ?, '', 'other', 'to-read', '[]', '2026-12-25')",
  );
  insertBook.run("b1", "l1", "Dune");
  insertBook.run("b2", "l1", "La Peste");
  insertBook.run("b3", "l2", "Astérix");
  return { repository: new SqliteLoansRepository(db), database: db };
}

function makeLoan(id: string, overrides: Partial<Parameters<typeof createLoan>[0]> = {}) {
  return createLoan(
    {
      id,
      bookId: "b1",
      direction: "lent",
      counterparty: "Marie",
      loanedOn: "2026-12-20",
      ...overrides,
    },
    "2026-12-25",
  );
}

describe("SqliteLoansRepository", () => {
  it("insère et liste les prêts d'une bibliothèque, du plus récent au plus ancien", () => {
    const { repository } = setup();
    repository.insert(makeLoan("loan-1", { loanedOn: "2026-12-20" }));
    repository.insert(makeLoan("loan-2", { loanedOn: "2026-12-22", bookId: "b2" }));
    repository.insert(makeLoan("loan-3", { bookId: "b3" }));

    expect(repository.listByLibrary("l1").map((loan) => loan.id)).toEqual(["loan-2", "loan-1"]);
    expect(repository.listByLibrary("l2").map((loan) => loan.id)).toEqual(["loan-3"]);
    expect(repository.listByBook("l1", "b1").map((loan) => loan.id)).toEqual(["loan-1"]);
    expect(repository.listByBook("l1", "b3")).toEqual([]);
  });

  it("retrouve un prêt et son prêt actif dans la bonne bibliothèque", () => {
    const { repository } = setup();
    const loan = makeLoan("loan-1");
    repository.insert(loan);

    expect(repository.findById("l1", "b1", "loan-1")).toEqual(loan);
    expect(repository.findById("l2", "b1", "loan-1")).toBeNull();
    expect(repository.findById("l1", "b2", "loan-1")).toBeNull();
    expect(repository.findActiveByBook("l1", "b1")).toEqual(loan);
    expect(repository.findActiveByBook("l1", "b2")).toBeNull();
  });

  it("refuse deux prêts actifs pour le même livre", () => {
    const { repository } = setup();
    repository.insert(makeLoan("loan-1"));
    expect(() => repository.insert(makeLoan("loan-2"))).toThrow();
  });

  it("autorise un nouveau prêt une fois le précédent rendu", () => {
    const { repository } = setup();
    const first = makeLoan("loan-1");
    repository.insert(first);
    repository.update({ ...first, returnedOn: "2026-12-24" });

    expect(repository.findActiveByBook("l1", "b1")).toBeNull();
    expect(repository.listByBook("l1", "b1")).toHaveLength(1);
    repository.insert(makeLoan("loan-2", { loanedOn: "2026-12-25" }));
    expect(repository.listByBook("l1", "b1").map((loan) => loan.id)).toEqual(["loan-2", "loan-1"]);
  });

  it("met à jour et supprime un prêt de la bonne bibliothèque", () => {
    const { repository } = setup();
    const loan = makeLoan("loan-1");
    repository.insert(loan);
    const updated = {
      ...loan,
      direction: "borrowed" as const,
      counterparty: "Paul",
      dueOn: "2027-01-10",
      returnedOn: "2026-12-24",
    };
    repository.update(updated);
    expect(repository.findById("l1", "b1", "loan-1")).toEqual(updated);

    expect(repository.delete("l2", "b1", "loan-1")).toBe(false);
    expect(repository.delete("l1", "b2", "loan-1")).toBe(false);
    expect(repository.delete("l1", "b1", "loan-1")).toBe(true);
    expect(repository.listByLibrary("l1")).toEqual([]);
  });

  it("supprime les prêts avec le livre", () => {
    const { repository, database } = setup();
    repository.insert(makeLoan("loan-1"));
    database.prepare("DELETE FROM books WHERE id = 'b1'").run();
    expect(repository.listByLibrary("l1")).toEqual([]);
  });

  it("refuse un sens de prêt invalide stocké en base", () => {
    const { repository, database } = setup();
    database.pragma("ignore_check_constraints = ON");
    database
      .prepare(
        "INSERT INTO book_loans (id, book_id, direction, counterparty, loaned_on) VALUES ('bad', 'b1', 'unknown', 'Marie', '2026-12-20')",
      )
      .run();
    expect(() => repository.listByLibrary("l1")).toThrow("Sens de prêt invalide en base.");
  });
});
