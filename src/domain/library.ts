import type { Copy, CopyStatus, Library, Loan, Purchase, Sale } from "./types.js";

export type LoanRefusal = "already-on-loan" | "listed-for-sale" | "sold";
export type SaleRefusal = "already-sold" | "on-loan";

/**
 * Normalise un tag pour la comparaison : Unicode NFC, espaces réduits, minuscules.
 */
export function normalizeTag(tag: string): string {
  return tag.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Nettoie une liste de tags : retire les vides, fusionne les doublons,
 * conserve l'ordre de première apparition.
 */
export function normalizeTags(tags: readonly string[]): string[] {
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const tag = normalizeTag(raw);
    if (tag !== "" && !seen.has(tag)) {
      seen.add(tag);
      normalized.push(tag);
    }
  }
  return normalized;
}

/** Un emprunt est actif tant qu'aucune date de retour n'est renseignée. */
export function isLoanActive(loan: Loan): boolean {
  return loan.returnedOn === undefined;
}

/**
 * Un emprunt actif est en retard si son échéance est strictement antérieure
 * à la date du jour (format AAAA-MM-JJ).
 */
export function isLoanOverdue(loan: Loan, today: string): boolean {
  return isLoanActive(loan) && loan.dueOn !== undefined && loan.dueOn < today;
}

/** Retourne l'emprunt actif d'un exemplaire, s'il existe. */
export function activeLoanFor(copyId: string, loans: readonly Loan[]): Loan | undefined {
  return loans.find((loan) => loan.copyId === copyId && isLoanActive(loan));
}

/**
 * Statut dérivé d'un exemplaire.
 * Priorité : vendu > emprunté > en vente > disponible.
 */
export function copyStatus(copy: Copy, loans: readonly Loan[]): CopyStatus {
  if (copy.sale !== undefined) return "sold";
  if (activeLoanFor(copy.id, loans) !== undefined) return "on-loan";
  if (copy.listing !== undefined) return "for-sale";
  return "available";
}

/** Motif empêchant un nouveau prêt, ou undefined si le prêt est possible. */
export function loanRefusal(copy: Copy, loans: readonly Loan[]): LoanRefusal | undefined {
  if (copy.sale !== undefined) return "sold";
  if (copy.listing !== undefined) return "listed-for-sale";
  if (activeLoanFor(copy.id, loans) !== undefined) return "already-on-loan";
  return undefined;
}

/** Motif empêchant la vente, ou undefined si la vente est possible. */
export function saleRefusal(copy: Copy, loans: readonly Loan[]): SaleRefusal | undefined {
  if (copy.sale !== undefined) return "already-sold";
  if (activeLoanFor(copy.id, loans) !== undefined) return "on-loan";
  return undefined;
}

/**
 * Bénéfice d'une revente : montant encaissé − frais − prix d'achat.
 * Un achat inconnu compte pour 0 (le résultat est alors une estimation).
 */
export function saleProfitCents(sale: Sale, purchase: Purchase | undefined): number {
  const feesCents = sale.feesCents ?? 0;
  const purchaseCents = purchase?.amountCents ?? 0;
  return sale.amountCents - feesCents - purchaseCents;
}

export interface LibraryStats {
  readonly works: number;
  readonly copies: number;
  readonly available: number;
  readonly onLoan: number;
  readonly overdue: number;
  readonly forSale: number;
  readonly sold: number;
  readonly purchaseTotalCents: number;
  readonly saleRevenueCents: number;
  readonly saleProfitCents: number;
}

/** Indicateurs du tableau de bord, calculés à partir de l'état de la bibliothèque. */
export function libraryStats(library: Library, today: string): LibraryStats {
  let available = 0;
  let onLoan = 0;
  let forSale = 0;
  let sold = 0;
  let purchaseTotalCents = 0;
  let saleRevenueCents = 0;
  let saleProfitCentsTotal = 0;

  for (const copy of library.copies) {
    const status = copyStatus(copy, library.loans);
    if (status === "available") available += 1;
    else if (status === "on-loan") onLoan += 1;
    else if (status === "for-sale") forSale += 1;
    else sold += 1;

    if (copy.purchase !== undefined) purchaseTotalCents += copy.purchase.amountCents;
    if (copy.sale !== undefined) {
      saleRevenueCents += copy.sale.amountCents;
      saleProfitCentsTotal += saleProfitCents(copy.sale, copy.purchase);
    }
  }

  let overdue = 0;
  for (const loan of library.loans) {
    if (isLoanOverdue(loan, today)) overdue += 1;
  }

  return {
    works: library.works.length,
    copies: library.copies.length,
    available,
    onLoan,
    overdue,
    forSale,
    sold,
    purchaseTotalCents,
    saleRevenueCents,
    saleProfitCents: saleProfitCentsTotal,
  };
}
