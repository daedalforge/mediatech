import { describe, expect, it } from "vitest";
import {
  canonicalIsbn,
  changeReadingStatus,
  createBook,
  findDuplicateBooks,
  isRating,
  isReadingStatus,
  libraryStats,
  matchesSearch,
  normalizeBookTitle,
  normalizeTag,
  normalizeTags,
  readingSummary,
  setRating,
  setReview,
  setTags,
  updateBook,
} from "./library.js";
import type { Book } from "./types.js";

const TODAY = "2026-12-25";

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: "b1",
    libraryId: "l1",
    title: "Dune",
    author: "Frank Herbert",
    status: "to-read",
    rating: null,
    review: null,
    isbn: null,
    description: null,
    tags: [],
    cover: null,
    locationId: null,
    addedOn: "2024-02-14",
    startedOn: null,
    finishedOn: null,
    ...overrides,
  };
}

describe("normalizeTag / normalizeTags", () => {
  it("nettoie un tag : espaces, NFC et minuscules", () => {
    expect(normalizeTag("  Science   Fiction ")).toBe("science fiction");
    expect(normalizeTag("E\u0301TE\u0301")).toBe("été");
    expect(normalizeTag("   ")).toBe("");
  });

  it("retire les vides, déduplique et conserve l'ordre", () => {
    expect(normalizeTags([" Science-fiction ", "science-fiction", "Coup de cœur", "", "coup de cœur"])).toEqual(["science-fiction", "coup de cœur"]);
  });
});

describe("normalizeBookTitle", () => {
  it("ignore la casse, les accents, la ponctuation et les espaces", () => {
    expect(normalizeBookTitle("  L’Étranger — Tome 1 ")).toBe("l etranger tome 1");
    expect(normalizeBookTitle("Cœur d'Afrique")).toBe("coeur d afrique");
    expect(normalizeBookTitle("   ")).toBe("");
  });
});

describe("canonicalIsbn", () => {
  it("ramène un ISBN valide en ISBN-13, y compris depuis l'ISBN-10", () => {
    expect(canonicalIsbn("2-07-036822-X")).toBe("9782070368228");
    expect(canonicalIsbn("978-2-07-036822-8")).toBe("9782070368228");
  });

  it("ignore les ISBN absents ou invalides", () => {
    expect(canonicalIsbn(null)).toBeNull();
    expect(canonicalIsbn(undefined)).toBeNull();
    expect(canonicalIsbn("pas un isbn")).toBeNull();
    expect(canonicalIsbn("9782070368229")).toBeNull();
  });
});

describe("findDuplicateBooks", () => {
  const peste = makeBook({
    id: "b1",
    title: "La Peste",
    author: "Albert Camus",
    isbn: "207036822X",
  });
  const dune = makeBook({
    id: "b2",
    title: "Dune",
    author: "Frank Herbert",
    isbn: "9782266307307",
  });
  const books = [peste, dune];

  it("reconnaît le même ISBN en ISBN-10 comme en ISBN-13", () => {
    expect(findDuplicateBooks({ title: "", isbn: "978-2-07-036822-8" }, books)).toEqual([
      { book: peste, kind: "isbn" },
    ]);
    expect(findDuplicateBooks({ title: "", isbn: "2-07-036822-x" }, books)).toEqual([
      { book: peste, kind: "isbn" },
    ]);
  });

  it("reconnaît le même titre normalisé, même sans ISBN", () => {
    expect(findDuplicateBooks({ title: "  LA PESTE ", isbn: null }, books)).toEqual([
      { book: peste, kind: "title" },
    ]);
    const etranger = makeBook({ id: "b3", title: "L'Étranger" });
    expect(findDuplicateBooks({ title: "l’etranger", isbn: "" }, [etranger])).toEqual([
      { book: etranger, kind: "title" },
    ]);
  });

  it("signale le même titre malgré un ISBN différent", () => {
    expect(findDuplicateBooks({ title: "La Peste", isbn: "9782070360420" }, books)).toEqual([
      { book: peste, kind: "title" },
    ]);
  });

  it("privilégie l'ISBN quand le titre et l'ISBN correspondent", () => {
    expect(
      findDuplicateBooks({ title: "La Peste", isbn: "9782070368228" }, books),
    ).toEqual([{ book: peste, kind: "isbn" }]);
  });

  it("signale tous les livres correspondants dans l'ordre de la bibliothèque", () => {
    const autrePeste = makeBook({ id: "b4", title: "La Peste", author: "Autre auteur" });
    expect(
      findDuplicateBooks({ title: "La Peste", isbn: "9782070368228" }, [autrePeste, dune, peste]),
    ).toEqual([
      { book: autrePeste, kind: "title" },
      { book: peste, kind: "isbn" },
    ]);
  });

  it("ignore les ISBN invalides, les titres vides et les livres différents", () => {
    const memeIsbnInvalide = makeBook({ id: "b5", title: "Autre titre", isbn: "123" });
    expect(
      findDuplicateBooks({ title: "Titre différent", isbn: "123" }, [memeIsbnInvalide, peste]),
    ).toEqual([]);
    expect(findDuplicateBooks({ title: "   ", isbn: null }, books)).toEqual([]);
    expect(
      findDuplicateBooks({ title: "Dune Messiah", isbn: "9782070360420" }, books),
    ).toEqual([]);
  });

  it("retourne une liste vide sans livre dans la bibliothèque", () => {
    expect(findDuplicateBooks({ title: "Dune", isbn: "9782266307307" }, [])).toEqual([]);
  });
});

describe("setTags", () => {
  it("normalise les tags et conserve le reste du livre", () => {
    const book = makeBook();
    const tagged = setTags(book, [" Science-fiction ", "classique", "science-fiction"]);
    expect(tagged.tags).toEqual(["science-fiction", "classique"]);
    expect(tagged.title).toBe("Dune");
    expect(book.tags).toEqual([]);
    expect(book.locationId).toBeNull();
  });

  it("range un livre et le retire de son emplacement", () => {
    const book = makeBook();
    const placed = updateBook(book, { locationId: "loc-1" }, TODAY);
    expect(placed.locationId).toBe("loc-1");
    expect(updateBook(placed, { locationId: null }, TODAY).locationId).toBeNull();
  });

  it("retourne le même objet si les tags sont identiques après normalisation", () => {
    const book = makeBook({ tags: ["classique"] });
    expect(setTags(book, ["classique"])).toBe(book);
    expect(setTags(book, [" Classique "])).toBe(book);
  });
});

describe("matchesSearch", () => {
  const book = makeBook({
    title: "La Peste",
    author: "Albert Camus",
    isbn: "978-2-07-036042-0",
    description: "Une épidémie à Oran.",
    tags: ["classique", "philosophie"],
  });

  it("cherche dans le titre, l'auteur, l'ISBN, la description et les tags", () => {
    expect(matchesSearch(book, "peste")).toBe(true);
    expect(matchesSearch(book, "camus")).toBe(true);
    expect(matchesSearch(book, "9782070360420")).toBe(true);
    expect(matchesSearch(book, "978-2-07-036042-0")).toBe(true);
    expect(matchesSearch(book, "epidemie")).toBe(true);
    expect(matchesSearch(book, "philosophie")).toBe(true);
    expect(matchesSearch(book, "dune")).toBe(false);
    expect(matchesSearch(book, "salon")).toBe(false);
    expect(matchesSearch(book, "salon", "Maison › Salon › Étagère A")).toBe(true);
    expect(matchesSearch(book, "maison étagère", "Maison › Salon › Étagère A")).toBe(true);
    expect(matchesSearch(book, "marie")).toBe(false);
    expect(matchesSearch(book, "marie", "", "Prêté à Marie")).toBe(true);
  });

  it("exige tous les mots et accepte une requête vide", () => {
    expect(matchesSearch(book, "camus oran")).toBe(true);
    expect(matchesSearch(book, "camus dune")).toBe(false);
    expect(matchesSearch(book, "   ")).toBe(true);
    expect(matchesSearch(book, "")).toBe(true);
  });
});

describe("createBook", () => {
  it("applique les valeurs par défaut et nettoie les champs", () => {
    const book = createBook({ id: "b1", libraryId: "l1", title: "  Dune  " }, TODAY);
    expect(book).toEqual({
      id: "b1",
      libraryId: "l1",
      title: "Dune",
      author: "",
      isbn: null,
      status: "to-read",
      rating: null,
      review: null,
      description: null,
      tags: [],
      cover: null,
      locationId: null,
      addedOn: TODAY,
      startedOn: null,
      finishedOn: null,
    });
  });

  it("date le début et la fin selon le statut initial", () => {
    expect(createBook({ id: "b1", libraryId: "l1", title: "Livre", status: "reading" }, TODAY)).toMatchObject({
      addedOn: TODAY,
      startedOn: TODAY,
      finishedOn: null,
    });
    expect(createBook({ id: "b2", libraryId: "l1", title: "Livre", status: "read" }, TODAY)).toMatchObject({
      addedOn: TODAY,
      startedOn: null,
      finishedOn: TODAY,
    });
  });

  it("normalise les tags et les textes optionnels", () => {
    const book = createBook(
      {
        id: "b1",
        libraryId: "l1",
        title: "Livre",
        author: "  Auteur ",
        isbn: "   ",
        description: "  Résumé  ",
        review: "   ",
        cover: "  ",
        tags: [" Science-fiction ", "science-fiction", ""],
      },
      TODAY,
    );
    expect(book).toMatchObject({
      author: "Auteur",
      isbn: null,
      description: "Résumé",
      review: null,
      cover: null,
      tags: ["science-fiction"],
    });
  });
});

describe("updateBook", () => {
  it("applique une modification partielle sans écraser le reste", () => {
    const book = makeBook({ tags: ["ancien"], description: "Ancienne description" });
    const updated = updateBook(
      book,
      {
        title: "  Nouveau titre ",
        author: "  Autrice ",
        isbn: " 9782070360420 ",
        description: "  Nouvelle description ",
        tags: [" Classique ", "classique", "Essai"],
        cover: " ",
      },
      TODAY,
    );
    expect(updated).toMatchObject({
      title: "Nouveau titre",
      author: "Autrice",
      isbn: "9782070360420",
      description: "Nouvelle description",
      tags: ["classique", "essai"],
      cover: null,
      addedOn: "2024-02-14",
    });
    expect(book.title).toBe("Dune");
  });

  it("applique les règles de statut, de note et d'avis", () => {
    const book = makeBook({ rating: 5, review: "Bien" });
    const updated = updateBook(
      book,
      { status: "reading", rating: null, review: "  Un avis  " },
      TODAY,
    );
    expect(updated).toMatchObject({
      status: "reading",
      startedOn: TODAY,
      finishedOn: null,
      rating: null,
      review: "Un avis",
    });
    expect(updateBook(updated, { status: "read" }, "2026-12-26").finishedOn).toBe("2026-12-26");
  });

  it("retourne le même objet quand le patch est vide", () => {
    const book = makeBook();
    expect(updateBook(book, {}, TODAY)).toBe(book);
  });
});
describe("changeReadingStatus", () => {
  it("retourne le même livre quand le statut ne change pas", () => {
    const book = makeBook();
    expect(changeReadingStatus(book, "to-read", TODAY)).toBe(book);
  });

  it("passe de À lire à En cours et date le début", () => {
    const book = makeBook();
    const updated = changeReadingStatus(book, "reading", TODAY);
    expect(updated.status).toBe("reading");
    expect(updated.startedOn).toBe(TODAY);
    expect(updated.finishedOn).toBe(null);
    expect(updated.addedOn).toBe("2024-02-14");
    expect(book.status).toBe("to-read");
    expect(book.startedOn).toBe(null);
  });

  it("passe de En cours à Lu en conservant la date de début", () => {
    const book = makeBook({ status: "reading", startedOn: "2026-12-01" });
    const updated = changeReadingStatus(book, "read", TODAY);
    expect(updated.status).toBe("read");
    expect(updated.startedOn).toBe("2026-12-01");
    expect(updated.finishedOn).toBe(TODAY);
  });

  it("passe directement de À lire à Lu avec seulement une date de fin", () => {
    const book = makeBook();
    const updated = changeReadingStatus(book, "read", TODAY);
    expect(updated.status).toBe("read");
    expect(updated.startedOn).toBe(null);
    expect(updated.finishedOn).toBe(TODAY);
  });

  it("démarre une relecture en repassant un livre Lu en En cours", () => {
    const book = makeBook({
      status: "read",
      startedOn: "2024-02-20",
      finishedOn: "2024-03-12",
      rating: 5,
      review: "Relu avec plaisir.",
    });
    const updated = changeReadingStatus(book, "reading", TODAY);
    expect(updated.status).toBe("reading");
    expect(updated.startedOn).toBe(TODAY);
    expect(updated.finishedOn).toBe(null);
    expect(updated.rating).toBe(5);
    expect(updated.review).toBe("Relu avec plaisir.");
  });

  it("efface les dates en repassant à À lire", () => {
    const reading = makeBook({ status: "reading", startedOn: "2026-12-01" });
    const back = changeReadingStatus(reading, "to-read", TODAY);
    expect(back.status).toBe("to-read");
    expect(back.startedOn).toBe(null);
    expect(back.finishedOn).toBe(null);

    const read = makeBook({
      status: "read",
      startedOn: "2026-12-01",
      finishedOn: "2026-12-10",
    });
    const reread = changeReadingStatus(read, "to-read", TODAY);
    expect(reread.startedOn).toBe(null);
    expect(reread.finishedOn).toBe(null);
  });

  it("conserve la note et l'avis lors d'un changement de statut", () => {
    const book = makeBook({ rating: 4, review: "Une lecture marquante." });
    const updated = changeReadingStatus(book, "reading", TODAY);
    expect(updated.rating).toBe(4);
    expect(updated.review).toBe("Une lecture marquante.");
  });
});

describe("garde-fous de type", () => {
  it("valide les statuts de lecture", () => {
    expect(isReadingStatus("to-read")).toBe(true);
    expect(isReadingStatus("reading")).toBe(true);
    expect(isReadingStatus("read")).toBe(true);
    expect(isReadingStatus("finished")).toBe(false);
    expect(isReadingStatus(2)).toBe(false);
  });

  it("valide les notes de 1 à 5", () => {
    for (const value of [1, 2, 3, 4, 5]) expect(isRating(value)).toBe(true);
    for (const value of [0, 6, 3.5, -1, "4", null, undefined, Number.NaN]) {
      expect(isRating(value)).toBe(false);
    }
  });
});

describe("setRating", () => {
  it("pose une note et l'efface avec null", () => {
    const book = makeBook();
    const rated = setRating(book, 4);
    expect(rated.rating).toBe(4);
    expect(book.rating).toBe(null);
    expect(setRating(rated, null).rating).toBe(null);
  });

  it("retourne le même objet si la note est inchangée", () => {
    const book = makeBook({ rating: 3 });
    expect(setRating(book, 3)).toBe(book);
  });
});

describe("setReview", () => {
  it("nettoie, enregistre et efface un avis", () => {
    const book = makeBook();
    const reviewed = setReview(book, "  Un très bon livre.  ");
    expect(reviewed.review).toBe("Un très bon livre.");
    expect(book.review).toBe(null);
    expect(setReview(reviewed, "   ").review).toBe(null);
    expect(setReview(reviewed, null).review).toBe(null);
  });

  it("retourne le même objet si l'avis est inchangé", () => {
    const book = makeBook({ review: "Bien" });
    expect(setReview(book, " Bien ")).toBe(book);
  });
});

describe("readingSummary", () => {
  it("compte les livres par statut", () => {
    const books = [
      makeBook({ id: "b1", status: "reading" }),
      makeBook({ id: "b2", status: "read" }),
      makeBook({ id: "b3", status: "read" }),
      makeBook({ id: "b4", status: "to-read" }),
    ];
    expect(readingSummary(books)).toEqual({ total: 4, toRead: 1, reading: 1, read: 2 });
  });

  it("retourne des zéros pour une liste vide", () => {
    expect(readingSummary([])).toEqual({ total: 0, toRead: 0, reading: 0, read: 0 });
  });
});

describe("libraryStats", () => {
  it("calcule les statistiques d'une bibliothèque sans mélanger les autres", () => {
    const books = [
      makeBook({ id: "b1", libraryId: "lib-1", status: "read", rating: 5, locationId: "loc-1", tags: ["roman", "sf"] }),
      makeBook({ id: "b2", libraryId: "lib-1", status: "reading", rating: 4, locationId: null, tags: ["roman", "classique"] }),
      makeBook({ id: "b3", libraryId: "lib-1", status: "to-read", rating: null, locationId: null, tags: ["bd"] }),
      makeBook({ id: "b4", libraryId: "lib-2", status: "read", rating: 1, locationId: "loc-2", tags: ["autre"] }),
    ];
    const locations = [
      { id: "loc-1", libraryId: "lib-1", parentId: null, level: "building" as const, name: "Maison", createdAt: "2026-01-01T00:00:00Z" },
      { id: "loc-2", libraryId: "lib-2", parentId: null, level: "building" as const, name: "Bureau", createdAt: "2026-01-01T00:00:00Z" },
    ];
    const loans = [
      {
        id: "l1",
        bookId: "b1",
        direction: "lent" as const,
        counterparty: "Thomas",
        loanedOn: "2026-12-01",
        dueOn: null,
        returnedOn: null,
        state: "active" as const,
      },
      {
        id: "l2",
        bookId: "b2",
        direction: "lent" as const,
        counterparty: "Léa",
        loanedOn: "2026-11-01",
        dueOn: null,
        returnedOn: "2026-11-15",
        state: "returned" as const,
      },
      {
        id: "l3",
        bookId: "b4",
        direction: "borrowed" as const,
        counterparty: "Camille",
        loanedOn: "2026-12-01",
        dueOn: null,
        returnedOn: null,
        state: "active" as const,
      },
    ];

    expect(libraryStats("lib-1", books, locations, loans, 3)).toEqual({
      total: 3,
      read: 1,
      reading: 1,
      toRead: 1,
      readPercent: 33,
      readingPercent: 33,
      averageRating: 4.5,
      ratedCount: 2,
      activeLoanCount: 1,
      locationCount: 1,
      unlocatedCount: 2,
      topTags: [
        { name: "roman", count: 2 },
        { name: "bd", count: 1 },
        { name: "classique", count: 1 },
      ],
    });
  });

  it("retourne des valeurs vides pour une bibliothèque sans livre", () => {
    expect(libraryStats("lib-empty", [], [], [])).toEqual({
      total: 0,
      read: 0,
      reading: 0,
      toRead: 0,
      readPercent: 0,
      readingPercent: 0,
      averageRating: null,
      ratedCount: 0,
      activeLoanCount: 0,
      locationCount: 0,
      unlocatedCount: 0,
      topTags: [],
    });
  });
});
