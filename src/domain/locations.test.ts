import { describe, expect, it } from "vitest";
import {
  buildLocationTree,
  countBooksInLibrary,
  countBooksInLocation,
  countUnlocatedBooks,
  libraryLocationFilterCounts,
  libraryLocationPathLabels,
  locationFilterCounts,
  locationLevelForParent,
  locationOptions,
  locationPath,
  locationPathLabels,
  locationSubtreeIds,
  matchesLocationFilter,
  normalizeLocationName,
  sameLocationName,
} from "./locations.js";
import type { Book, Library, Location } from "./types.js";

function makeLocation(overrides: Partial<Location> = {}): Location {
  return {
    id: "loc-1",
    libraryId: "l1",
    parentId: null,
    level: "building",
    name: "Maison",
    createdAt: "2026-12-26T10:00:00.000Z",
    ...overrides,
  };
}

function makeBook(locationId: string | null): Book {
  return {
    id: `b-${locationId ?? "none"}`,
    libraryId: "l1",
    title: "Livre",
    author: "",
    isbn: null,
    status: "to-read",
    rating: null,
    review: null,
    description: null,
    tags: [],
    cover: null,
    locationId,
    addedOn: "2026-12-26",
    startedOn: null,
    finishedOn: null,
  };
}

const locations: Location[] = [
  makeLocation({ id: "maison", level: "building", name: "Maison" }),
  makeLocation({ id: "salon", parentId: "maison", level: "room", name: "Salon" }),
  makeLocation({ id: "etagere-a", parentId: "salon", level: "shelf", name: "Étagère A" }),
  makeLocation({ id: "etagere-b", parentId: "salon", level: "shelf", name: "Étagère B" }),
  makeLocation({ id: "bureau", parentId: "maison", level: "room", name: "Bureau" }),
  makeLocation({ id: "bureau-pro", level: "building", name: "Bureau pro" }),
];

const libraries: Library[] = [
  {
    id: "l1",
    ownerId: "u1",
    name: "Mon carnet",
    createdAt: "2026-12-26T10:00:00.000Z",
  },
  {
    id: "l2",
    ownerId: "u1",
    name: "BD",
    createdAt: "2026-12-26T10:00:00.000Z",
  },
];

describe("noms d'emplacements", () => {
  it("nettoie les noms", () => {
    expect(normalizeLocationName("  Étagère   A  ")).toBe("Étagère A");
    expect(normalizeLocationName("E\u0301tage\u0300re A")).toBe("Étagère A");
  });

  it("compare sans tenir compte de la casse", () => {
    expect(sameLocationName("Étagère A", "  ÉTAGÈRE   A ")).toBe(true);
    expect(sameLocationName("Étagère A", "Étagère B")).toBe(false);
  });
});

describe("niveaux", () => {
  it("déduit le niveau d'un enfant depuis son parent", () => {
    expect(locationLevelForParent(null)).toBe("building");
    expect(locationLevelForParent(locations[0]!)).toBe("room");
    expect(locationLevelForParent(locations[1]!)).toBe("shelf");
    expect(locationLevelForParent(locations[2]!)).toBeNull();
  });
});

describe("arborescence", () => {
  it("construit les chemins et conserve l'ordre fourni", () => {
    const tree = buildLocationTree(locations);
    expect(tree.map((node) => node.name)).toEqual(["Maison", "Bureau pro"]);
    expect(tree[0]?.children.map((node) => node.name)).toEqual(["Salon", "Bureau"]);
    expect(tree[0]?.children[0]?.children.map((node) => node.name)).toEqual(["Étagère A", "Étagère B"]);
    expect(tree[0]?.children[0]?.children[0]).toMatchObject({
      id: "etagere-a",
      depth: 2,
      path: ["Maison", "Salon", "Étagère A"],
      pathLabel: "Maison › Salon › Étagère A",
    });
  });

  it("indexe les chemins et retourne null pour un identifiant inconnu", () => {
    expect(locationPathLabels(locations).get("bureau")).toBe("Maison › Bureau");
    expect(locationPath(locations, "etagere-b")).toBe("Maison › Salon › Étagère B");
    expect(locationPath(locations, "inconnu")).toBeNull();
  });

  it("préfixe les chemins par la bibliothèque racine", () => {
    const labels = libraryLocationPathLabels(libraries, locations);
    expect(labels.get("bureau")).toBe("Mon carnet › Maison › Bureau");
    expect(labels.get("etagere-b")).toBe("Mon carnet › Maison › Salon › Étagère B");
  });

  it("ignore les cycles éventuels", () => {
    const cyclic: Location[] = [
      makeLocation({ id: "a", parentId: "b", level: "room" }),
      makeLocation({ id: "b", parentId: "a", level: "building" }),
    ];
    expect(buildLocationTree(cyclic)).toEqual([]);
  });

  it("aplatit les emplacements dans l'ordre de l'arborescence avec leur chemin", () => {
    expect(locationOptions(locations)).toEqual([
      { id: "maison", label: "Maison", depth: 0 },
      { id: "salon", label: "Maison › Salon", depth: 1 },
      { id: "etagere-a", label: "Maison › Salon › Étagère A", depth: 2 },
      { id: "etagere-b", label: "Maison › Salon › Étagère B", depth: 2 },
      { id: "bureau", label: "Maison › Bureau", depth: 1 },
      { id: "bureau-pro", label: "Bureau pro", depth: 0 },
    ]);
  });
});

describe("sous-arbre, comptages et filtre", () => {
  it("retourne un sous-arbre et un ensemble vide pour un identifiant inconnu", () => {
    expect([...locationSubtreeIds(locations, "salon")]).toEqual([
      "salon",
      "etagere-a",
      "etagere-b",
    ]);
    expect(locationSubtreeIds(locations, "inconnu").size).toBe(0);
  });

  it("compte les livres dans les descendants et les non rangés", () => {
    const books = [makeBook("etagere-a"), makeBook("etagere-b"), makeBook("bureau"), makeBook(null)];
    expect(countBooksInLocation(books, locations, "salon")).toBe(2);
    expect(countBooksInLocation(books, locations, "maison")).toBe(3);
    expect(countUnlocatedBooks(books)).toBe(1);
    const counts = locationFilterCounts(books, locations);
    expect(counts.all).toBe(4);
    expect(counts.unlocated).toBe(1);
    expect(counts.byLocation.get("salon")).toBe(2);
    expect(counts.byLocation.get("maison")).toBe(3);
    expect(counts.byLocation.get("bureau")).toBe(1);
  });

  it("compte les livres par bibliothèque racine", () => {
    const books = [
      makeBook("etagere-a"),
      { ...makeBook(null), id: "b-l2", libraryId: "l2" },
    ];
    expect(countBooksInLibrary(books, "l1")).toBe(1);
    expect(countBooksInLibrary(books, "l2")).toBe(1);
    const counts = libraryLocationFilterCounts(books, locations, libraries);
    expect(counts.byLibrary.get("l1")).toBe(1);
    expect(counts.byLibrary.get("l2")).toBe(1);
    expect(counts.unlocated).toBe(1);
  });

  it("filtre par emplacement, sous-arbre ou non rangés", () => {
    const books = [makeBook("etagere-a"), makeBook("bureau-pro"), makeBook(null)];
    expect(books.filter((book) => matchesLocationFilter(book, locations, { kind: "all" }))).toHaveLength(3);
    expect(books.filter((book) => matchesLocationFilter(book, locations, { kind: "unlocated" }))).toHaveLength(1);
    expect(
      books.filter((book) =>
        matchesLocationFilter(book, locations, { kind: "location", locationId: "maison" }),
      ),
    ).toHaveLength(1);
    expect(
      books.filter((book) =>
        matchesLocationFilter(book, locations, { kind: "location", locationId: "etagere-a" }),
      ),
    ).toHaveLength(1);
  });

  it("filtre par bibliothèque racine, y compris ses livres non rangés", () => {
    const books = [
      makeBook("etagere-a"),
      makeBook(null),
      { ...makeBook("etagere-a"), id: "b-l2", libraryId: "l2" },
    ];
    expect(
      books.filter((book) =>
        matchesLocationFilter(book, locations, { kind: "library", libraryId: "l1" }),
      ),
    ).toHaveLength(2);
    expect(
      books.filter((book) =>
        matchesLocationFilter(book, locations, { kind: "library", libraryId: "l2" }),
      ),
    ).toHaveLength(1);
  });
});
