import { describe, expect, it } from "vitest";
import type { Book, BookType, Rating, ReadingStatus } from "../domain/types.js";
import {
  BOOK_SORTS,
  DEFAULT_LIST_PREFERENCES,
  LIST_PREFERENCES_KEY,
  activeFacetCount,
  loadListPreferences,
  matchesFacetFilters,
  matchesRatingFilter,
  ratingFacetCounts,
  saveListPreferences,
  sortBooks,
  sortHeaderAria,
  tagFacetCounts,
  tagFacetOptions,
  toggleHeaderSort,
  typeFacetCounts,
  type FacetSelection,
  type PreferenceStorage,
} from "./list-query.js";

function book(overrides: Partial<Book> & { id: string; title: string }): Book {
  const type: BookType = overrides.type ?? "novel";
  const status: ReadingStatus = overrides.status ?? "to-read";
  const rating: Rating | null = overrides.rating ?? null;
  return {
    id: overrides.id,
    libraryId: "l1",
    title: overrides.title,
    author: overrides.author ?? "",
    isbn: null,
    type,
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
  book({ id: "dune", title: "Dune", author: "Frank Herbert", type: "novel", status: "read", rating: 5, tags: ["sf", "classique"], addedOn: "2024-01-01", finishedOn: "2024-02-01", locationId: "maison-salon" }),
  book({ id: "etranger", title: "L’Étranger", author: "Albert Camus", type: "novel", status: "read", rating: 4, tags: ["classique"], addedOn: "2024-03-01", finishedOn: "2024-04-01" }),
  book({ id: "asterix", title: "Astérix", author: "René Goscinny", type: "comic", status: "to-read", tags: ["humour"], addedOn: "2024-02-01", locationId: "bureau" }),
  book({ id: "hobbit", title: "Le Hobbit", author: "J. R. R. Tolkien", type: "novel", status: "reading", tags: ["sf"], addedOn: "2023-12-01", locationId: "maison-salon-etagere" }),
  book({ id: "cuisine", title: "Cuisine", author: "", type: "essay", status: "read", rating: 2, tags: ["cuisine"], addedOn: "2024-01-15", finishedOn: "2024-01-20", locationId: "bureau" }),
];

const LABELS = new Map<string, string>([
  ["maison-salon", "Maison › Salon"],
  ["maison-salon-etagere", "Maison › Salon › Étagère A"],
  ["bureau", "Bureau"],
]);

function facets(overrides: Partial<FacetSelection> = {}): FacetSelection {
  return {
    types: overrides.types ?? new Set(),
    tags: overrides.tags ?? new Set(),
    rating: overrides.rating ?? "all",
  };
}

function labelFor(bookValue: Book): string | null {
  return bookValue.locationId === null ? null : (LABELS.get(bookValue.locationId) ?? null);
}

describe("filtres de facettes", () => {
  it("combine les facettes avec ET et les valeurs d’une facette avec OU", () => {
    const onlyNovels = facets({ types: new Set<BookType>(["novel"]) });
    expect(BOOKS.filter((item) => matchesFacetFilters(item, onlyNovels)).map((item) => item.id)).toEqual([
      "dune",
      "etranger",
      "hobbit",
    ]);

    const novelOrComic = facets({ types: new Set<BookType>(["novel", "comic"]) });
    expect(BOOKS.filter((item) => matchesFacetFilters(item, novelOrComic))).toHaveLength(4);

    const sfOrClassic = facets({ tags: new Set(["sf", "classique"]) });
    expect(BOOKS.filter((item) => matchesFacetFilters(item, sfOrClassic)).map((item) => item.id)).toEqual([
      "dune",
      "etranger",
      "hobbit",
    ]);

    const novelsClassic = facets({ types: new Set<BookType>(["novel"]), tags: new Set(["classique"]) });
    expect(BOOKS.filter((item) => matchesFacetFilters(item, novelsClassic)).map((item) => item.id)).toEqual([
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
    expect(activeFacetCount(facets({ types: new Set<BookType>(["novel"]), tags: new Set(["sf"]), rating: "unrated" }))).toBe(3);
  });

  it("calcule les compteurs en ignorant la facette comptée", () => {
    const onlyNovels = facets({ types: new Set<BookType>(["novel"]) });
    expect(typeFacetCounts(BOOKS, onlyNovels)).toEqual({ novel: 3, comic: 1, manga: 0, essay: 1, other: 0 });

    const novelClassic = facets({
      types: new Set<BookType>(["novel"]),
      tags: new Set(["classique"]),
    });
    expect(
      tagFacetCounts(BOOKS, novelClassic, ["sf", "classique", "humour", "cuisine", "absent"]),
    ).toEqual({
      sf: 2,
      classique: 2,
      humour: 0,
      cuisine: 0,
      absent: 0,
    });

    const novelsFourPlus = facets({
      types: new Set<BookType>(["novel"]),
      rating: "four-plus",
    });
    expect(ratingFacetCounts(BOOKS, novelsFourPlus)).toEqual({ all: 3, "four-plus": 2, unrated: 1 });
  });

  it("trie les tags par fréquence puis par nom", () => {
    expect(tagFacetOptions(BOOKS)).toEqual(["classique", "sf", "cuisine", "humour"]);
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

  it("trie par type, note et dates avec les valeurs absentes en dernier", () => {
    expect(sortBooks(BOOKS, "type-asc", labelFor).map((item) => item.type)).toEqual([
      "novel",
      "novel",
      "novel",
      "comic",
      "essay",
    ]);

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
    expect(sortHeaderAria("title-asc", "type")).toBe("none");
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
});
