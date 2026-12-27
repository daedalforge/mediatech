import { LOAN_DIRECTIONS } from "./types.js";
import type {
  Loan,
  LoanDirection,
  LoanPatch,
  LoanState,
  LoanView,
  NewLoan,
} from "./types.js";

export const MAX_LOAN_COUNTERPARTY_LENGTH = 120;

export function isLoanDirection(value: unknown): value is LoanDirection {
  return typeof value === "string" && (LOAN_DIRECTIONS as readonly string[]).includes(value);
}

/** Nettoie un nom de personne : NFC, espaces superflus retirés. */
export function normalizeCounterparty(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Vérifie qu'une chaîne est une date calendaire valide au format AAAA-MM-JJ. */
export function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** État d'un prêt : rendu, en retard (échéance dépassée) ou en cours. */
export function loanState(loan: Loan, today: string): LoanState {
  if (loan.returnedOn !== null) return "returned";
  if (loan.dueOn !== null && loan.dueOn < today) return "overdue";
  return "active";
}

export function withLoanState(loan: Loan, today: string): LoanView {
  return { ...loan, state: loanState(loan, today) };
}

/** Date de retour prévue cohérente avec la date du prêt. */
export function isLoanDateRangeValid(
  loanedOn: string,
  dueOn: string | null,
  returnedOn: string | null = null,
): boolean {
  if (dueOn !== null && dueOn < loanedOn) return false;
  if (returnedOn !== null && returnedOn < loanedOn) return false;
  return true;
}

/** Crée un prêt en cours ; la date du prêt vaut par défaut la date du jour. */
export function createLoan(input: NewLoan, today: string): Loan {
  return {
    id: input.id,
    bookId: input.bookId,
    direction: input.direction,
    counterparty: normalizeCounterparty(input.counterparty),
    loanedOn: input.loanedOn ?? today,
    dueOn: input.dueOn ?? null,
    returnedOn: null,
  };
}

/** Applique une modification partielle sans toucher à la date de retour. */
export function updateLoan(loan: Loan, patch: LoanPatch): Loan {
  let next = loan;
  if (patch.direction !== undefined) next = { ...next, direction: patch.direction };
  if (patch.counterparty !== undefined) {
    next = { ...next, counterparty: normalizeCounterparty(patch.counterparty) };
  }
  if (patch.loanedOn !== undefined) next = { ...next, loanedOn: patch.loanedOn };
  if (patch.dueOn !== undefined) next = { ...next, dueOn: patch.dueOn };
  return next;
}

/** Clôt un prêt à la date du jour ; un prêt déjà rendu reste inchangé. */
export function returnLoan(loan: Loan, today: string): Loan {
  return loan.returnedOn !== null ? loan : { ...loan, returnedOn: today };
}

/** Noms de personnes déjà utilisés dans les prêts, sans doublon de casse. */
export function loanCounterparties(loans: readonly Loan[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const loan of loans) {
    const name = normalizeCounterparty(loan.counterparty);
    const key = name.toLocaleLowerCase("fr");
    if (name === "" || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}
