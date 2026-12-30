import type { Book, LoanView } from "../domain/types.js";

export type RatingFilter = "all" | "four-plus" | "unrated";
export const LOAN_FILTERS = [
  { key: "all", label: "Tous les prêts" },
  { key: "active", label: "Prêts en cours" },
  { key: "lent", label: "Prêtés" },
  { key: "borrowed", label: "Empruntés" },
  { key: "overdue", label: "En retard" },
  { key: "none", label: "Sans prêt" },
] as const;
export type LoanFilter = (typeof LOAN_FILTERS)[number]["key"];
export const INFO_FILTERS = [
  { key: "all", label: "Toutes les informations" },
  { key: "missing", label: "Informations manquantes" },
] as const;
export type InfoFilter = (typeof INFO_FILTERS)[number]["key"];
export const MISSING_INFO_FIELDS = [
  "author",
  "isbn",
  "tags",
  "description",
  "cover",
  "location",
] as const;
export type MissingInfoField = (typeof MISSING_INFO_FIELDS)[number];
export type BookView = "grid" | "list";
export type FacetKey = "tags" | "rating";
export type SortHeaderKind = "title" | "rating" | "added" | "location";

export const BOOK_SORTS = [
  { key: "added-desc", label: "Ajout récent", group: "Date" },
  { key: "added-asc", label: "Ajout ancien", group: "Date" },
  { key: "finished-desc", label: "Lecture la plus récente", group: "Date" },
  { key: "finished-asc", label: "Lecture la plus ancienne", group: "Date" },
  { key: "title-asc", label: "Titre, A à Z", group: "Titre et auteur" },
  { key: "title-desc", label: "Titre, Z à A", group: "Titre et auteur" },
  { key: "author-asc", label: "Auteur, A à Z", group: "Titre et auteur" },
  { key: "author-desc", label: "Auteur, Z à A", group: "Titre et auteur" },
  { key: "rating-desc", label: "Note, de 5 à 1", group: "Classement" },
  { key: "rating-asc", label: "Note, de 1 à 5", group: "Classement" },
  { key: "location", label: "Emplacement, A à Z", group: "Classement" },
  { key: "location-desc", label: "Emplacement, Z à A", group: "Classement" },
] as const;

export type BookSort = (typeof BOOK_SORTS)[number]["key"];

export const SORT_GROUPS: readonly string[] = [
  ...new Set(BOOK_SORTS.map((sort) => sort.group)),
];

export const RATING_FILTERS = [
  { key: "all", label: "Toutes les notes" },
  { key: "four-plus", label: "4 étoiles et plus" },
  { key: "unrated", label: "Non notés" },
] as const;

export const SORT_HEADERS: Readonly<Record<SortHeaderKind, readonly [BookSort, BookSort]>> = {
  title: ["title-asc", "title-desc"],
  rating: ["rating-desc", "rating-asc"],
  added: ["added-desc", "added-asc"],
  location: ["location", "location-desc"],
};

export const LIST_PREFERENCES_KEY = "mediatech-list-preferences";
export const MOBILE_VIEW_KEY = "mediatech-mobile-view-v2";
export const DEFAULT_LIST_PREFERENCES = { sort: "added-desc", view: "grid" } as const;
export const DEFAULT_MOBILE_VIEW: BookView = "grid";

export interface FacetSelection {
  readonly tags: ReadonlySet<string>;
  readonly rating: RatingFilter;
}

export interface ListPreferences {
  readonly sort: BookSort;
  readonly view: BookView;
}

export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const COLLATOR = new Intl.Collator("fr-FR", {
  sensitivity: "base",
  numeric: true,
  ignorePunctuation: true,
});

export function matchesRatingFilter(book: Pick<Book, "rating">, rating: RatingFilter): boolean {
  if (rating === "all") return true;
  if (rating === "four-plus") return book.rating !== null && book.rating >= 4;
  return book.rating === null;
}

export function matchesLoanFilter(loan: LoanView | null, filter: LoanFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "active":
      return loan !== null;
    case "none":
      return loan === null;
    case "lent":
      return loan !== null && loan.direction === "lent";
    case "borrowed":
      return loan !== null && loan.direction === "borrowed";
    case "overdue":
      return loan !== null && loan.state === "overdue";
  }
}

export function loanFilterLabel(filter: LoanFilter): string {
  return LOAN_FILTERS.find((option) => option.key === filter)?.label ?? filter;
}

/** Liste les informations partagées d'un livre qui sont absentes. */
export function missingInfoFields(
  book: Pick<Book, "author" | "isbn" | "tags" | "description" | "cover" | "locationId">,
): MissingInfoField[] {
  const missing: MissingInfoField[] = [];
  if (book.author.trim() === "") missing.push("author");
  if (book.isbn === null || book.isbn.trim() === "") missing.push("isbn");
  if (book.tags.length === 0) missing.push("tags");
  if (book.description === null || book.description.trim() === "") missing.push("description");
  if (book.cover === null || book.cover.trim() === "") missing.push("cover");
  if (book.locationId === null) missing.push("location");
  return missing;
}

export function matchesInfoFilter(
  book: Pick<Book, "author" | "isbn" | "tags" | "description" | "cover" | "locationId">,
  filter: InfoFilter,
): boolean {
  return filter === "all" || missingInfoFields(book).length > 0;
}

export function infoFilterLabel(filter: InfoFilter): string {
  return INFO_FILTERS.find((option) => option.key === filter)?.label ?? filter;
}

/** Compte les livres par complétion ; le périmètre fourni ignore déjà ce filtre. */
export function infoFacetCounts(
  books: readonly Pick<Book, "author" | "isbn" | "tags" | "description" | "cover" | "locationId">[],
): Record<InfoFilter, number> {
  let missing = 0;
  for (const book of books) {
    if (missingInfoFields(book).length > 0) missing += 1;
  }
  return { all: books.length, missing };
}

/** Compte les livres par état de prêt ; le périmètre fourni ignore déjà ce filtre. */
export function loanFacetCounts(
  books: readonly Pick<Book, "id">[],
  activeLoan: (bookId: string) => LoanView | null,
): Record<LoanFilter, number> {
  const counts: Record<LoanFilter, number> = {
    all: books.length,
    active: 0,
    lent: 0,
    borrowed: 0,
    overdue: 0,
    none: 0,
  };
  for (const book of books) {
    const loan = activeLoan(book.id);
    if (loan === null) {
      counts.none += 1;
      continue;
    }
    counts.active += 1;
    if (loan.direction === "lent") counts.lent += 1;
    else counts.borrowed += 1;
    if (loan.state === "overdue") counts.overdue += 1;
  }
  return counts;
}

/** ET entre les facettes, OU à l'intérieur de chaque facette. */
export function matchesFacetFilters(
  book: Pick<Book, "tags" | "rating">,
  facets: FacetSelection,
  ignore: FacetKey | null = null,
): boolean {
  if (ignore !== "tags" && facets.tags.size > 0 && !book.tags.some((tag) => facets.tags.has(tag))) {
    return false;
  }
  if (ignore !== "rating" && !matchesRatingFilter(book, facets.rating)) return false;
  return true;
}

export function activeFacetCount(facets: FacetSelection): number {
  return facets.tags.size + (facets.rating === "all" ? 0 : 1);
}

export function hasActiveFacets(facets: FacetSelection): boolean {
  return activeFacetCount(facets) > 0;
}

export function tagFacetOptions(allBooks: readonly Pick<Book, "tags">[]): string[] {
  const counts = new Map<string, number>();
  for (const book of allBooks) {
    for (const tag of book.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.keys()].sort((first, second) => {
    const byCount = (counts.get(second) ?? 0) - (counts.get(first) ?? 0);
    return byCount !== 0 ? byCount : COLLATOR.compare(first, second);
  });
}

export function tagFacetCounts(
  scopeBooks: readonly Pick<Book, "tags" | "rating">[],
  facets: FacetSelection,
  tags: readonly string[],
): Record<string, number> {
  const counts = Object.fromEntries(tags.map((tag) => [tag, 0])) as Record<string, number>;
  for (const book of scopeBooks) {
    if (!matchesFacetFilters(book, facets, "tags")) continue;
    for (const tag of book.tags) {
      const current = counts[tag];
      if (current !== undefined) counts[tag] = current + 1;
    }
  }
  return counts;
}

export function ratingFacetCounts(
  scopeBooks: readonly Pick<Book, "tags" | "rating">[],
  facets: FacetSelection,
): Record<RatingFilter, number> {
  const counts: Record<RatingFilter, number> = { all: 0, "four-plus": 0, unrated: 0 };
  for (const book of scopeBooks) {
    if (!matchesFacetFilters(book, facets, "rating")) continue;
    counts.all += 1;
    if (book.rating !== null && book.rating >= 4) counts["four-plus"] += 1;
    if (book.rating === null) counts.unrated += 1;
  }
  return counts;
}

function compareTitles(first: Pick<Book, "title" | "id">, second: Pick<Book, "title" | "id">): number {
  return COLLATOR.compare(first.title, second.title) || first.id.localeCompare(second.id);
}

function compareAuthors(
  first: Pick<Book, "author" | "title" | "id">,
  second: Pick<Book, "author" | "title" | "id">,
  sign: number,
): number {
  const firstAuthor = first.author.trim();
  const secondAuthor = second.author.trim();
  if (firstAuthor === "" && secondAuthor === "") return compareTitles(first, second);
  if (firstAuthor === "") return 1;
  if (secondAuthor === "") return -1;
  return (
    sign * COLLATOR.compare(firstAuthor, secondAuthor) || compareTitles(first, second)
  );
}

function compareNullableDates(
  first: string | null,
  second: string | null,
  sign: number,
): number {
  if (first === null && second === null) return 0;
  if (first === null) return 1;
  if (second === null) return -1;
  return sign * first.localeCompare(second);
}

function compareRatings(
  first: Pick<Book, "rating" | "title" | "id">,
  second: Pick<Book, "rating" | "title" | "id">,
  sign: number,
): number {
  if (first.rating === null && second.rating === null) return 0;
  if (first.rating === null) return 1;
  if (second.rating === null) return -1;
  return sign * (first.rating - second.rating) || compareTitles(first, second);
}

function sortDirection(sort: BookSort): number {
  return sort.endsWith("-desc") ? -1 : 1;
}

/** Retourne une nouvelle liste triée ; les valeurs absentes restent en dernier. */
export function sortBooks(
  books: readonly Book[],
  sort: BookSort,
  locationLabel: (book: Book) => string | null,
): Book[] {
  const list = [...books];
  const kind = sort.split("-")[0];
  const sign = sortDirection(sort);

  list.sort((first, second) => {
    switch (kind) {
      case "title":
        return sign * COLLATOR.compare(first.title, second.title) || first.id.localeCompare(second.id);
      case "author":
        return compareAuthors(first, second, sign);
      case "rating":
        return compareRatings(first, second, sign) || compareTitles(first, second);
      case "finished":
        return compareNullableDates(first.finishedOn, second.finishedOn, sign) || compareTitles(first, second);
      case "location": {
        const firstPath = locationLabel(first);
        const secondPath = locationLabel(second);
        if (firstPath === null && secondPath !== null) return 1;
        if (firstPath !== null && secondPath === null) return -1;
        if (firstPath !== null && secondPath !== null) {
          const order = sign * COLLATOR.compare(firstPath, secondPath);
          if (order !== 0) return order;
        }
        return compareTitles(first, second);
      }
      case "added":
      default:
        return compareNullableDates(first.addedOn, second.addedOn, sign) || compareTitles(first, second);
    }
  });
  return list;
}

export function sortHeaderAria(
  sort: BookSort,
  kind: SortHeaderKind,
): "none" | "ascending" | "descending" {
  const pair = SORT_HEADERS[kind];
  if (sort !== pair[0] && sort !== pair[1]) return "none";
  return sort.endsWith("-desc") ? "descending" : "ascending";
}

export function toggleHeaderSort(sort: BookSort, kind: SortHeaderKind): BookSort {
  const pair = SORT_HEADERS[kind];
  return sort === pair[0] ? pair[1] : pair[0];
}

function defaultStorage(): PreferenceStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function isBookSort(value: unknown): value is BookSort {
  return typeof value === "string" && BOOK_SORTS.some((sort) => sort.key === value);
}

export function isBookView(value: unknown): value is BookView {
  return value === "grid" || value === "list";
}

export function loadListPreferences(storage: PreferenceStorage | null = defaultStorage()): ListPreferences {
  const fallback: ListPreferences = {
    sort: DEFAULT_LIST_PREFERENCES.sort,
    view: DEFAULT_LIST_PREFERENCES.view,
  };
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(LIST_PREFERENCES_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return fallback;
    const value = parsed as { sort?: unknown; view?: unknown };
    return {
      sort: isBookSort(value.sort) ? value.sort : fallback.sort,
      view: isBookView(value.view) ? value.view : fallback.view,
    };
  } catch {
    return fallback;
  }
}

/** Vue mobile : les cartes sont l'affichage par défaut. */
export function loadMobileView(storage: PreferenceStorage | null = defaultStorage()): BookView {
  if (!storage) return DEFAULT_MOBILE_VIEW;
  try {
    const raw = storage.getItem(MOBILE_VIEW_KEY);
    return isBookView(raw) ? raw : DEFAULT_MOBILE_VIEW;
  } catch {
    return DEFAULT_MOBILE_VIEW;
  }
}

export function saveMobileView(
  view: BookView,
  storage: PreferenceStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(MOBILE_VIEW_KEY, view);
  } catch {
    // Le stockage local est facultatif : la liste reste utilisable sans préférences.
  }
}

export function saveListPreferences(
  preferences: ListPreferences,
  storage: PreferenceStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(LIST_PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    // Le stockage local est facultatif : la liste reste utilisable sans préférences.
  }
}
