/**
 * Types du domaine métier de Mediatech.
 * Vocabulaire, règles et invariants : docs/BUSINESS.md.
 */

export type ItemType = "book" | "comic" | "film" | "game" | "magazine" | "music" | "other";

export type CopyCondition = "new" | "good" | "fair" | "worn";

/** Emplacement physique d'un exemplaire dans le stock. */
export interface StockLocation {
  zone: string;
  shelf?: string;
  slot?: string;
}

/** Notice bibliographique, partagée par un ou plusieurs exemplaires. */
export interface Work {
  id: string;
  title: string;
  type: ItemType;
  creators: readonly string[];
  year?: number;
  isbn?: string;
  publisher?: string;
  /** Tags libres normalisés (thèmes, statut de lecture, etc.). */
  tags: readonly string[];
}

/** Achat d'un exemplaire (un don est un achat à 0 centime). */
export interface Purchase {
  /** Date au format AAAA-MM-JJ. */
  date: string;
  amountCents: number;
  source?: string;
  note?: string;
}

/** Mise en vente d'un exemplaire. */
export interface Listing {
  /** Date de mise en vente au format AAAA-MM-JJ. */
  listedOn?: string;
  askingPriceCents: number;
}

/** Revente effective d'un exemplaire. */
export interface Sale {
  /** Date de vente au format AAAA-MM-JJ. */
  soldOn: string;
  amountCents: number;
  feesCents?: number;
  channel?: string;
  buyer?: string;
  note?: string;
}

/** Exemplaire physique d'une notice. */
export interface Copy {
  id: string;
  workId: string;
  condition?: CopyCondition;
  location?: StockLocation;
  purchase?: Purchase;
  listing?: Listing;
  sale?: Sale;
}

/** Emprunt d'un exemplaire. Il reste actif tant que returnedOn est absent. */
export interface Loan {
  id: string;
  copyId: string;
  /** Nom libre de l'emprunteur en v1 (entité Contact à venir). */
  borrower: string;
  /** Date de prêt au format AAAA-MM-JJ. */
  loanedOn: string;
  /** Échéance optionnelle au format AAAA-MM-JJ. */
  dueOn?: string;
  /** Date de retour au format AAAA-MM-JJ. */
  returnedOn?: string;
  note?: string;
}

/** État d'un exemplaire, dérivé des emprunts et de la revente. */
export type CopyStatus = "available" | "on-loan" | "for-sale" | "sold";

/** Ensemble des données d'une bibliothèque personnelle. */
export interface Library {
  works: readonly Work[];
  copies: readonly Copy[];
  loans: readonly Loan[];
}
