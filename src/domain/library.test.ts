import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activeLoanFor,
  copyStatus,
  isLoanActive,
  isLoanOverdue,
  libraryStats,
  loanRefusal,
  normalizeTag,
  normalizeTags,
  saleProfitCents,
  saleRefusal,
} from "./library.js";
import type { Copy, Library, Loan, Purchase, Sale, Work } from "./types.js";

const TODAY = "2026-12-25";

function makeWork(overrides: Partial<Work> & Pick<Work, "id">): Work {
  return { title: "Titre", type: "book", creators: [], tags: [], ...overrides };
}

type CopyOverrides = Partial<Omit<Copy, "id" | "workId">> & Pick<Copy, "id" | "workId">;

function makeCopy(overrides: CopyOverrides): Copy {
  return { ...overrides };
}

type LoanOverrides = Partial<Omit<Loan, "id" | "copyId" | "borrower" | "loanedOn">> &
  Pick<Loan, "id" | "copyId" | "borrower" | "loanedOn">;

function makeLoan(overrides: LoanOverrides): Loan {
  return { ...overrides };
}

describe("normalizeTag", () => {
  it("nettoie les espaces, compose en NFC et passe en minuscules", () => {
    assert.equal(normalizeTag("  Science   Fiction "), "science fiction");
    assert.equal(normalizeTag("E\u0301TE\u0301"), "été");
  });

  it("retourne une chaîne vide pour un tag vide ou composé d'espaces", () => {
    assert.equal(normalizeTag("   "), "");
  });
});

describe("normalizeTags", () => {
  it("retire les vides, déduplique et conserve l'ordre", () => {
    assert.deepEqual(
      normalizeTags(["  SF ", "sf", "", "  À   lire ", "à lire"]),
      ["sf", "à lire"],
    );
  });

  it("accepte une liste vide", () => {
    assert.deepEqual(normalizeTags([]), []);
  });
});

describe("emprunts", () => {
  const openLoan = makeLoan({
    id: "l1",
    copyId: "c1",
    borrower: "Camille",
    loanedOn: "2026-12-01",
    dueOn: "2026-12-24",
  });

  it("reconnaît un emprunt actif et un emprunt clôturé", () => {
    assert.equal(isLoanActive(openLoan), true);
    assert.equal(isLoanActive({ ...openLoan, returnedOn: "2026-12-20" }), false);
  });

  it("détecte le retard uniquement après l'échéance", () => {
    assert.equal(isLoanOverdue(openLoan, TODAY), true);
    assert.equal(isLoanOverdue({ ...openLoan, dueOn: TODAY }, TODAY), false);
    assert.equal(isLoanOverdue({ ...openLoan, dueOn: "2026-12-26" }, TODAY), false);
  });

  it("ne considère pas en retard un emprunt sans échéance ou déjà rendu", () => {
    const noDueDate = makeLoan({
      id: "l2",
      copyId: "c2",
      borrower: "Alex",
      loanedOn: "2026-12-01",
    });
    assert.equal(isLoanOverdue(noDueDate, TODAY), false);
    assert.equal(isLoanOverdue({ ...openLoan, returnedOn: "2026-12-20" }, TODAY), false);
  });

  it("retrouve l'emprunt actif d'un exemplaire", () => {
    const returned = makeLoan({
      id: "l3",
      copyId: "c2",
      borrower: "Alex",
      loanedOn: "2026-11-01",
      returnedOn: "2026-11-15",
    });
    const loans = [openLoan, returned];
    assert.equal(activeLoanFor("c1", loans), openLoan);
    assert.equal(activeLoanFor("c2", loans), undefined);
    assert.equal(activeLoanFor("c3", loans), undefined);
  });
});

describe("copyStatus", () => {
  const copy = makeCopy({ id: "c1", workId: "w1" });
  const activeLoan = makeLoan({
    id: "l1",
    copyId: "c1",
    borrower: "Camille",
    loanedOn: "2026-12-01",
  });
  const returnedLoan = { ...activeLoan, returnedOn: "2026-12-20" };

  it("dérive les quatre statuts depuis les données", () => {
    assert.equal(copyStatus(copy, []), "available");
    assert.equal(copyStatus(copy, [activeLoan]), "on-loan");
    assert.equal(
      copyStatus(makeCopy({ id: "c2", workId: "w1", listing: { askingPriceCents: 900 } }), []),
      "for-sale",
    );
    assert.equal(
      copyStatus(
        makeCopy({ id: "c3", workId: "w1", sale: { soldOn: "2026-12-01", amountCents: 900 } }),
        [],
      ),
      "sold",
    );
  });

  it("ignore les emprunts clôturés", () => {
    assert.equal(copyStatus(copy, [returnedLoan]), "available");
  });
});

describe("refus de prêt et de vente", () => {
  const free = makeCopy({ id: "c1", workId: "w1" });
  const activeLoan = makeLoan({
    id: "l1",
    copyId: "c1",
    borrower: "Camille",
    loanedOn: "2026-12-01",
  });
  const returnedLoan = { ...activeLoan, returnedOn: "2026-12-20" };
  const listed = makeCopy({ id: "c2", workId: "w1", listing: { askingPriceCents: 1200 } });
  const sold = makeCopy({
    id: "c3", workId: "w1",
    sale: { soldOn: "2026-12-01", amountCents: 1200 },
  });

  it("autorise le prêt d'un exemplaire disponible", () => {
    assert.equal(loanRefusal(free, []), undefined);
    assert.equal(loanRefusal(free, [returnedLoan]), undefined);
  });

  it("refuse le prêt selon le statut de l'exemplaire", () => {
    assert.equal(loanRefusal(free, [activeLoan]), "already-on-loan");
    assert.equal(loanRefusal(listed, []), "listed-for-sale");
    assert.equal(loanRefusal(sold, []), "sold");
  });

  it("autorise ou refuse la vente selon le statut de l'exemplaire", () => {
    assert.equal(saleRefusal(free, []), undefined);
    assert.equal(saleRefusal(listed, []), undefined);
    assert.equal(saleRefusal(free, [activeLoan]), "on-loan");
    assert.equal(saleRefusal(sold, []), "already-sold");
  });
});

describe("saleProfitCents", () => {
  const sale: Sale = { soldOn: "2026-12-20", amountCents: 2500 };
  const purchase: Purchase = { date: "2026-01-10", amountCents: 1800 };

  it("soustrait le prix d'achat du montant encaissé", () => {
    assert.equal(saleProfitCents(sale, purchase), 700);
  });

  it("soustrait aussi les frais de vente", () => {
    assert.equal(saleProfitCents({ ...sale, feesCents: 300 }, purchase), 400);
  });

  it("compte un achat inconnu pour 0", () => {
    assert.equal(saleProfitCents(sale, undefined), 2500);
  });

  it("peut produire une perte", () => {
    assert.equal(saleProfitCents({ ...sale, amountCents: 1000, feesCents: 300 }, purchase), -1100);
  });
});

describe("libraryStats", () => {
  const work = makeWork({ id: "w1", title: "Dune", creators: ["Frank Herbert"], tags: ["sf"] });
  const copies: Copy[] = [
    makeCopy({ id: "c1", workId: "w1", purchase: { date: "2025-01-01", amountCents: 1200 } }),
    makeCopy({ id: "c2", workId: "w1", purchase: { date: "2025-02-01", amountCents: 2000 } }),
    makeCopy({
      id: "c3", workId: "w1",
      purchase: { date: "2025-03-01", amountCents: 1500 },
      listing: { askingPriceCents: 2500 },
    }),
    makeCopy({
      id: "c4", workId: "w1",
      purchase: { date: "2025-04-01", amountCents: 1000 },
      sale: { soldOn: "2026-11-01", amountCents: 1800, feesCents: 200 },
    }),
    makeCopy({ id: "c5", workId: "w1", purchase: { date: "2025-05-01", amountCents: 500 } }),
    makeCopy({ id: "c6", workId: "w1" }),
  ];
  const loans: Loan[] = [
    makeLoan({
      id: "l1", copyId: "c2", borrower: "Camille",
      loanedOn: "2026-12-10", dueOn: "2027-01-05",
    }),
    makeLoan({
      id: "l2", copyId: "c5", borrower: "Alex",
      loanedOn: "2026-12-01", dueOn: "2026-12-20",
    }),
    makeLoan({
      id: "l3", copyId: "c3", borrower: "Sam",
      loanedOn: "2026-10-01", dueOn: "2026-10-15", returnedOn: "2026-10-10",
    }),
  ];
  const library: Library = { works: [work], copies, loans };

  it("agrège les statuts, les dépenses, les ventes et le bénéfice", () => {
    assert.deepEqual(libraryStats(library, TODAY), {
      works: 1,
      copies: 6,
      available: 2,
      onLoan: 2,
      overdue: 1,
      forSale: 1,
      sold: 1,
      purchaseTotalCents: 6200,
      saleRevenueCents: 1800,
      saleProfitCents: 600,
    });
  });

  it("retourne des zéros pour une bibliothèque vide", () => {
    assert.deepEqual(libraryStats({ works: [], copies: [], loans: [] }, TODAY), {
      works: 0,
      copies: 0,
      available: 0,
      onLoan: 0,
      overdue: 0,
      forSale: 0,
      sold: 0,
      purchaseTotalCents: 0,
      saleRevenueCents: 0,
      saleProfitCents: 0,
    });
  });
});
