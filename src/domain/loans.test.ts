import { describe, expect, it } from "vitest";
import {
  createLoan,
  isDateOnly,
  isLoanDateRangeValid,
  isLoanDirection,
  loanCounterparties,
  loanState,
  normalizeCounterparty,
  returnLoan,
  updateLoan,
  withLoanState,
} from "./loans.js";
import type { Loan } from "./types.js";

const TODAY = "2026-12-25";

function makeLoan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: "loan-1",
    bookId: "b1",
    direction: "lent",
    counterparty: "Marie",
    loanedOn: "2026-12-01",
    dueOn: null,
    returnedOn: null,
    ...overrides,
  };
}

describe("normalizeCounterparty / isLoanDirection", () => {
  it("nettoie le nom de la personne", () => {
    expect(normalizeCounterparty("  Marie   Curie ")).toBe("Marie Curie");
    expect(normalizeCounterparty("E\u0301lodie")).toBe("Élodie");
  });

  it("reconnaît les deux sens de prêt", () => {
    expect(isLoanDirection("lent")).toBe(true);
    expect(isLoanDirection("borrowed")).toBe(true);
    expect(isLoanDirection("returned")).toBe(false);
    expect(isLoanDirection(null)).toBe(false);
  });
});

describe("isDateOnly", () => {
  it("accepte une date calendaire valide", () => {
    expect(isDateOnly("2026-12-25")).toBe(true);
    expect(isDateOnly("2024-02-29")).toBe(true);
  });

  it("refuse les formats et dates impossibles", () => {
    expect(isDateOnly("2026-2-5")).toBe(false);
    expect(isDateOnly("2026-02-30")).toBe(false);
    expect(isDateOnly("2026-13-01")).toBe(false);
    expect(isDateOnly("25/12/2026")).toBe(false);
    expect(isDateOnly("")).toBe(false);
  });
});

describe("loanState / withLoanState", () => {
  it("est en cours sans échéance ou avant l'échéance", () => {
    expect(loanState(makeLoan(), TODAY)).toBe("active");
    expect(loanState(makeLoan({ dueOn: "2026-12-25" }), TODAY)).toBe("active");
    expect(loanState(makeLoan({ dueOn: "2026-12-26" }), TODAY)).toBe("active");
  });

  it("est en retard quand l'échéance est dépassée", () => {
    expect(loanState(makeLoan({ dueOn: "2026-12-24" }), TODAY)).toBe("overdue");
  });

  it("est rendu dès qu'une date de retour existe, même en retard", () => {
    expect(
      loanState(makeLoan({ dueOn: "2026-12-01", returnedOn: "2026-12-02" }), TODAY),
    ).toBe("returned");
  });

  it("ajoute l'état calculé à la vue", () => {
    const loan = makeLoan({ dueOn: "2026-12-20" });
    expect(withLoanState(loan, TODAY)).toEqual({ ...loan, state: "overdue" });
    expect(loan).not.toHaveProperty("state");
  });
});

describe("isLoanDateRangeValid", () => {
  it("accepte des dates cohérentes", () => {
    expect(isLoanDateRangeValid("2026-12-01", null)).toBe(true);
    expect(isLoanDateRangeValid("2026-12-01", "2026-12-01")).toBe(true);
    expect(isLoanDateRangeValid("2026-12-01", "2026-12-10", "2026-12-05")).toBe(true);
  });

  it("refuse un retour prévu ou effectif avant le prêt", () => {
    expect(isLoanDateRangeValid("2026-12-10", "2026-12-09")).toBe(false);
    expect(isLoanDateRangeValid("2026-12-10", null, "2026-12-09")).toBe(false);
  });
});

describe("createLoan", () => {
  it("prend la date du jour par défaut et normalise le nom", () => {
    const loan = createLoan(
      {
        id: "loan-1",
        bookId: "b1",
        direction: "borrowed",
        counterparty: "  Paul   Martin ",
      },
      TODAY,
    );
    expect(loan).toEqual({
      id: "loan-1",
      bookId: "b1",
      direction: "borrowed",
      counterparty: "Paul Martin",
      loanedOn: TODAY,
      dueOn: null,
      returnedOn: null,
    });
  });

  it("respecte les dates fournies et reste en cours", () => {
    const loan = createLoan(
      {
        id: "loan-1",
        bookId: "b1",
        direction: "lent",
        counterparty: "Marie",
        loanedOn: "2026-12-01",
        dueOn: "2027-01-01",
      },
      TODAY,
    );
    expect(loan.loanedOn).toBe("2026-12-01");
    expect(loan.dueOn).toBe("2027-01-01");
    expect(loan.returnedOn).toBeNull();
  });
});

describe("updateLoan", () => {
  it("applique seulement les champs fournis", () => {
    const loan = makeLoan({ dueOn: "2027-01-10" });
    expect(updateLoan(loan, { counterparty: "  Paul  " })).toEqual({
      ...loan,
      counterparty: "Paul",
    });
    expect(updateLoan(loan, { dueOn: null })).toEqual({ ...loan, dueOn: null });
    expect(updateLoan(loan, { direction: "borrowed", loanedOn: "2026-12-05" })).toEqual({
      ...loan,
      direction: "borrowed",
      loanedOn: "2026-12-05",
    });
    expect(updateLoan(loan, {})).toEqual(loan);
  });

  it("ne modifie aucune date de retour", () => {
    const returned = makeLoan({ returnedOn: "2026-12-20" });
    expect(updateLoan(returned, { counterparty: "Paul" }).returnedOn).toBe("2026-12-20");
  });
});

describe("returnLoan", () => {
  it("clôt le prêt à la date fournie", () => {
    const loan = makeLoan();
    expect(returnLoan(loan, TODAY)).toEqual({ ...loan, returnedOn: TODAY });
    expect(loan.returnedOn).toBeNull();
  });

  it("laisse un prêt déjà rendu inchangé", () => {
    const returned = makeLoan({ returnedOn: "2026-12-20" });
    expect(returnLoan(returned, TODAY)).toBe(returned);
  });
});

describe("loanCounterparties", () => {
  it("déduplique les noms sans tenir compte de la casse et de l'ordre", () => {
    const loans: Loan[] = [
      makeLoan({ id: "l1", counterparty: " Marie " }),
      makeLoan({ id: "l2", counterparty: "paul" }),
      makeLoan({ id: "l3", counterparty: "MARIE" }),
      makeLoan({ id: "l4", counterparty: "  " }),
      makeLoan({ id: "l5", counterparty: "Paul" }),
    ];
    expect(loanCounterparties(loans)).toEqual(["Marie", "paul"]);
  });
});
