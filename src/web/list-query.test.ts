import { describe, expect, it } from "vitest";
import type { Book, LoanView, Rating, ReadingStatus } from "../domain/types.js";
import {
  BOOK_SORTS,
  DEFAULT_LIST_PREFERENCES,
  DEFAULT_MOBILE_VIEW,
  INFO_FILTERS,
  LIST_PREFERENCES_KEY,
  LOAN_FILTERS,
  MOBILE_VIEW_KEY,
  activeFacetCount,
  infoFacetCounts,
  infoFilterLabel,
  loadListPreferences,
  loadMobileView,
  loanFacetCounts,
  loanFilterLabel,
  matchesInfoFilter,
  matchesLoanFilter,
  matchesFacetFilters,
  matchesRatingFilter,
  missingInfoFields,
  ratingFacetCounts,
  saveListPreferences,
  saveMobileView,
  sortBooks,
  sortHeaderAria,
  tagFacetCounts,
  tagFacetOptions,
  toggleHeaderSort,
  type FacetSelection,
  type PreferenceStorage,
} from "./list-query.js";

const loans: Record<string, LoanView> = {
  dune: {
    id: "loan-dune",
    bookId: "dune",
    direction: "lent",
    counterparty: "Marie",
    loanedOn: "2024-03-01",
    dueOn: "2024-04-01",
    returnedOn: null,
    state: "active",
  },
  etranger: {
    id: "loan-etranger",
    bookId: "etranger",
    direction: "borrowed",
    counterparty: "Paul",
    loanedOn: "2024-03-01",
    dueOn: "2024-02-01",
    returnedOn: null,
    state: "overdue",
  },
};

function book(overrides: Partial<Book> & { id: string; title: string }): Book {
  const status: ReadingStatus = overrides.status ?? "to-read";
  const rating: Rating | null = overrides.rating ?? null;
  return {
    id: overrides.id,
    libraryId: "l1",
    title: overrides.title,
    author: overrides.author ?? "",
    isbn: null,
    status,
    rating,
    review: null,
    description: null,
    tags: overrides.tags ?? [],
    cover: null,
    locationId: overrides.locationId ?? null,
    addedOn: overrides.addedOn ?? "2024-01-01",
    startedOn: null,
    finishedOn: overrides.finishedOn ?? null,
  };
}

const BOOKS: Book[] = [
  book({ id: "dune", title: "Dune", author: "Frank Herbert", status: "read", rating: 5, tags: ["roman", "sf", "classique"], addedOn: "2024-01-01", finishedOn: "2024-02-01", locationId: "maison-salon" }),
  book({ id: "etranger", title: "L’Étranger", author: "Albert Camus", status: "read", rating: 4, tags: ["roman", "classique"], addedOn: "2024-03-01", finishedOn: "2024-04-01" }),
  book({ id: "asterix", title: "Astérix", author: "René Goscinny", status: "to-read", tags: ["bd", "humour"], addedOn: "2024-02-01", locationId: "bureau" }),
  book({ id: "hobbit", title: "Le Hobbit", author: "J. R. R. Tolkien", status: "reading", tags: ["roman", "sf"], addedOn: "2023-12-01", locationId: "maison-salon-etagere" }),
  book({ id: "cuisine", title: "Cuisine", author: "", status: "read", rating: 2, tags: ["essai", "cuisine"], addedOn: "2024-01-15", finishedOn: "2024-01-20", locationId: "bureau" }),
];

const LABELS = new Map<string, string>([
  ["maison-salon", "Maison › Salon"],
  ["maison-salon-etagere", "Maison › Salon › Étagère A"],
  ["bureau", "Bureau"],
]);

function facets(overrides: Partial<FacetSelection> = {}): FacetSelection {
  return {
    tags: overrides.tags ?? new Set(),
    rating: overrides.rating ?? "all",
  };
}

function labelFor(bookValue: Book): string | null {
  return bookValue.locationId === null ? null : (LABELS.get(bookValue.locationId) ?? null);
}

describe("filtres de facettes", () => {
  it("combine les facettes avec ET et les valeurs d’une facette avec OU", () => {
    const onlyComics = facets({ tags: new Set(["bd"]) });
    expect(BOOKS.filter((item) => matchesFacetFilters(item, onlyComics)).map((item) => item.id)).toEqual([
      "asterix",
    ]);

    const novelsOrComics = facets({ tags: new Set(["roman", "bd"]) });
    expect(BOOKS.filter((item) => matchesFacetFilters(item, novelsOrComics))).toHaveLength(4);

    const sfOrClassic = facets({ tags: new Set(["sf", "classique"]) });
    expect(BOOKS.filter((item) => matchesFacetFilters(item, sfOrClassic)).map((item) => item.id)).toEqual([
      "dune",
      "etranger",
      "hobbit",
    ]);

    const novelsFourPlus = facets({ tags: new Set(["roman"]), rating: "four-plus" });
    expect(BOOKS.filter((item) => matchesFacetFilters(item, novelsFourPlus)).map((item) => item.id)).toEqual([
      "dune",
      "etranger",
    ]);
  });

  it("gère les filtres de note", () => {
    expect(matchesRatingFilter({ rating: null }, "all")).toBe(true);
    expect(matchesRatingFilter({ rating: 4 }, "four-plus")).toBe(true);
    expect(matchesRatingFilter({ rating: 3 }, "four-plus")).toBe(false);
    expect(matchesRatingFilter({ rating: null }, "four-plus")).toBe(false);
    expect(matchesRatingFilter({ rating: null }, "unrated")).toBe(true);
    expect(matchesRatingFilter({ rating: 3 }, "unrated")).toBe(false);
    expect(activeFacetCount(facets({ tags: new Set(["sf"]), rating: "unrated" }))).toBe(2);
  });

  it("calcule les compteurs en ignorant la facette comptée", () => {
    const onlyNovels = facets({ tags: new Set(["roman"]) });
    expect(
      tagFacetCounts(BOOKS, onlyNovels, ["roman", "sf", "classique", "bd", "humour", "essai", "cuisine", "absent"]),
    ).toEqual({
      roman: 3,
      sf: 2,
      classique: 2,
      bd: 1,
      humour: 1,
      essai: 1,
      cuisine: 1,
      absent: 0,
    });

    const novelsFourPlus = facets({
      tags: new Set(["roman"]),
      rating: "four-plus",
    });
    expect(ratingFacetCounts(BOOKS, novelsFourPlus)).toEqual({ all: 3, "four-plus": 2, unrated: 1 });
  });

  it("trie les tags par fréquence puis par nom", () => {
    expect(tagFacetOptions(BOOKS)).toEqual([
      "roman",
      "classique",
      "sf",
      "bd",
      "cuisine",
      "essai",
      "humour",
    ]);
  });
});

describe("tri de la liste", () => {
  it("trie par titre et par auteur dans les deux sens, auteurs vides en dernier", () => {
    expect(sortBooks(BOOKS, "title-asc", labelFor).map((item) => item.title)).toEqual([
      "Astérix",
      "Cuisine",
      "Dune",
      "Le Hobbit",
      "L’Étranger",
    ]);
    expect(sortBooks(BOOKS, "title-desc", labelFor).map((item) => item.title)).toEqual([
      "L’Étranger",
      "Le Hobbit",
      "Dune",
      "Cuisine",
      "Astérix",
    ]);

    for (const sort of ["author-asc", "author-desc"] as const) {
      const sorted = sortBooks(BOOKS, sort, labelFor);
      expect(sorted.at(-1)?.title).toBe("Cuisine");
    }
    expect(sortBooks(BOOKS, "author-asc", labelFor).map((item) => item.author)).toEqual([
      "Albert Camus",
      "Frank Herbert",
      "J. R. R. Tolkien",
      "René Goscinny",
      "",
    ]);
  });

  it("trie par note et dates avec les valeurs absentes en dernier", () => {
    for (const sort of ["rating-desc", "rating-asc"] as const) {
      const sorted = sortBooks(BOOKS, sort, labelFor);
      expect(sorted.slice(-2).every((item) => item.rating === null)).toBe(true);
    }
    expect(sortBooks(BOOKS, "rating-desc", labelFor).map((item) => item.rating)).toEqual([5, 4, 2, null, null]);

    expect(sortBooks(BOOKS, "finished-desc", labelFor).map((item) => item.finishedOn)).toEqual([
      "2024-04-01",
      "2024-02-01",
      "2024-01-20",
      null,
      null,
    ]);

    expect(sortBooks(BOOKS, "added-asc", labelFor).map((item) => item.addedOn)).toEqual([
      "2023-12-01",
      "2024-01-01",
      "2024-01-15",
      "2024-02-01",
      "2024-03-01",
    ]);
  });

  it("trie par emplacement avec les non rangés en dernier", () => {
    for (const sort of ["location", "location-desc"] as const) {
      const sorted = sortBooks(BOOKS, sort, labelFor);
      expect(sorted.at(-1)?.title).toBe("L’Étranger");
    }
    expect(sortBooks(BOOKS, "location", labelFor).map((item) => item.locationId)).toEqual([
      "bureau",
      "bureau",
      "maison-salon",
      "maison-salon-etagere",
      null,
    ]);
  });

  it("suit l’état des en-têtes triables", () => {
    expect(BOOK_SORTS.some((sort) => sort.key === "rating-desc")).toBe(true);
    expect(sortHeaderAria("rating-desc", "rating")).toBe("descending");
    expect(sortHeaderAria("title-asc", "title")).toBe("ascending");
    expect(sortHeaderAria("title-asc", "location")).toBe("none");
    expect(toggleHeaderSort("rating-desc", "rating")).toBe("rating-asc");
    expect(toggleHeaderSort("title-desc", "title")).toBe("title-asc");
    expect(toggleHeaderSort("location", "location")).toBe("location-desc");
    expect(toggleHeaderSort("added-desc", "title")).toBe("title-asc");
  });
});

describe("préférences de liste", () => {
  function fakeStorage(initial: string | null = null): PreferenceStorage & { value: string | null } {
    const storage = {
      value: initial,
      getItem(): string | null {
        return storage.value;
      },
      setItem(_key: string, value: string): void {
        storage.value = value;
      },
    };
    return storage;
  }

  it(" Lit les préférences valides, sinon retombe sur les défauts", () => {
    const valid = fakeStorage(JSON.stringify({ sort: "title-desc", view: "list" }));
    expect(loadListPreferences(valid)).toEqual({ sort: "title-desc", view: "list" });
    expect(loadListPreferences(fakeStorage("pas du json"))).toEqual(DEFAULT_LIST_PREFERENCES);
    expect(loadListPreferences(fakeStorage(JSON.stringify({ sort: "inconnu", view: "table" })))).toEqual(DEFAULT_LIST_PREFERENCES);
    expect(loadListPreferences(fakeStorage(JSON.stringify({ sort: "type-asc", view: "grid" })))).toEqual(DEFAULT_LIST_PREFERENCES);
    expect(loadListPreferences(null)).toEqual(DEFAULT_LIST_PREFERENCES);
  });

  it("enregistre le tri et la vue sans casser si le stockage échoue", () => {
    const storage = fakeStorage();
    saveListPreferences({ sort: "author-desc", view: "list" }, storage);
    expect(storage.value).toBe(JSON.stringify({ sort: "author-desc", view: "list" }));
    expect(JSON.parse(storage.value ?? "{}")).toMatchObject({ sort: "author-desc", view: "list" });

    const failing: PreferenceStorage = {
      getItem: () => {
        throw new Error("refusé");
      },
      setItem: () => {
        throw new Error("refusé");
      },
    };
    expect(() => saveListPreferences({ sort: "title-asc", view: "grid" }, failing)).not.toThrow();
    expect(loadListPreferences(failing)).toEqual(DEFAULT_LIST_PREFERENCES);
    expect(LIST_PREFERENCES_KEY).toBe("mediatech-list-preferences");
  });

  it("mémorise une vue mobile distincte, en cartes par défaut", () => {
    const storage = fakeStorage();
    expect(loadMobileView(storage)).toBe(DEFAULT_MOBILE_VIEW);
    expect(loadMobileView(null)).toBe("grid");

    saveMobileView("list", storage);
    expect(storage.value).toBe("list");
    expect(loadMobileView(storage)).toBe("list");

    expect(loadMobileView(fakeStorage("table"))).toBe("grid");
    expect(loadMobileView(fakeStorage("list"))).toBe("list");

    const failing: PreferenceStorage = {
      getItem: () => {
        throw new Error("refusé");
      },
      setItem: () => {
        throw new Error("refusé");
      },
    };
    expect(() => saveMobileView("grid", failing)).not.toThrow();
    expect(loadMobileView(failing)).toBe("grid");
    expect(MOBILE_VIEW_KEY).toBe("mediatech-mobile-view-v2");
  });
});

describe("filtre par prêt", () => {
  it("distingue les prêtés, les empruntés, les retards et l'absence de prêt", () => {
    expect(matchesLoanFilter(null, "all")).toBe(true);
    expect(matchesLoanFilter(loans.dune ?? null, "all")).toBe(true);
    expect(matchesLoanFilter(loans.dune ?? null, "active")).toBe(true);
    expect(matchesLoanFilter(loans.etranger ?? null, "active")).toBe(true);
    expect(matchesLoanFilter(null, "active")).toBe(false);
    expect(matchesLoanFilter(null, "none")).toBe(true);
    expect(matchesLoanFilter(loans.dune ?? null, "none")).toBe(false);
    expect(matchesLoanFilter(loans.dune ?? null, "lent")).toBe(true);
    expect(matchesLoanFilter(loans.etranger ?? null, "lent")).toBe(false);
    expect(matchesLoanFilter(loans.etranger ?? null, "borrowed")).toBe(true);
    expect(matchesLoanFilter(loans.dune ?? null, "borrowed")).toBe(false);
    expect(matchesLoanFilter(loans.etranger ?? null, "overdue")).toBe(true);
    expect(matchesLoanFilter(loans.dune ?? null, "overdue")).toBe(false);
    expect(matchesLoanFilter(null, "overdue")).toBe(false);
    expect(LOAN_FILTERS.map((option) => option.label)).toEqual([
      "Tous les prêts",
      "Prêts en cours",
      "Prêtés",
      "Empruntés",
      "En retard",
      "Sans prêt",
    ]);
    expect(loanFilterLabel("active")).toBe("Prêts en cours");
    expect(loanFilterLabel("overdue")).toBe("En retard");
  });

  it("compte les livres par état de prêt dans le périmètre fourni", () => {
    const activeLoan = (bookId: string): LoanView | null => loans[bookId] ?? null;
    expect(loanFacetCounts(BOOKS, activeLoan)).toEqual({
      all: 5,
      active: 2,
      lent: 1,
      borrowed: 1,
      overdue: 1,
      none: 3,
    });
  });
});

describe("filtre informations manquantes", () => {
  const complete: Book = {
    ...book({ id: "complet", title: "Livre complet" }),
    author: "Autrice",
    isbn: "9782070368228",
    tags: ["roman"],
    description: "Un résumé.",
    cover: "https://exemple.test/cover.jpg",
    locationId: "maison-salon",
  };

  it("détecte chaque information absente d’un livre", () => {
    expect(missingInfoFields(complete)).toEqual([]);
    expect(missingInfoFields({ ...complete, author: "  " })).toEqual(["author"]);
    expect(missingInfoFields({ ...complete, isbn: "" })).toEqual(["isbn"]);
    expect(missingInfoFields({ ...complete, tags: [] })).toEqual(["tags"]);
    expect(missingInfoFields({ ...complete, description: " " })).toEqual(["description"]);
    expect(missingInfoFields({ ...complete, cover: null })).toEqual(["cover"]);
    expect(missingInfoFields({ ...complete, locationId: null })).toEqual(["location"]);
    expect(
      missingInfoFields({
        ...complete,
        author: "",
        isbn: null,
        tags: [],
        description: null,
        cover: "",
        locationId: null,
      }),
    ).toEqual(["author", "isbn", "tags", "description", "cover", "location"]);
  });

  it("filtre les livres incomplets et compte le périmètre fourni", () => {
    const incomplete = { ...complete, id: "incomplet", cover: null };
    expect(matchesInfoFilter(complete, "all")).toBe(true);
    expect(matchesInfoFilter(complete, "missing")).toBe(false);
    expect(matchesInfoFilter(incomplete, "missing")).toBe(true);
    expect(INFO_FILTERS.map((option) => option.label)).toEqual([
      "Toutes les informations",
      "Informations manquantes",
    ]);
    expect(infoFilterLabel("missing")).toBe("Informations manquantes");
    expect(infoFacetCounts([complete, incomplete, BOOKS[0]!])).toEqual({
      all: 3,
      missing: 2,
    });
  });
});
