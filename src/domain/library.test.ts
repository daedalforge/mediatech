import { describe, expect, it } from "vitest";
import {
  changeReadingStatus,
  createBook,
  isBookType,
  isRating,
  isReadingStatus,
  matchesSearch,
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
    type: "novel",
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
    type: "novel",
    isbn: "978-2-07-036042-0",
    description: "Une épidémie à Oran.",
    tags: ["classique", "philosophie"],
  });

  it("cherche dans le titre, l'auteur, le type, l'ISBN, la description et les tags", () => {
    expect(matchesSearch(book, "peste")).toBe(true);
    expect(matchesSearch(book, "camus")).toBe(true);
    expect(matchesSearch(book, "roman")).toBe(true);
    expect(matchesSearch(book, "9782070360420")).toBe(true);
    expect(matchesSearch(book, "978-2-07-036042-0")).toBe(true);
    expect(matchesSearch(book, "epidemie")).toBe(true);
    expect(matchesSearch(book, "philosophie")).toBe(true);
    expect(matchesSearch(book, "dune")).toBe(false);
    expect(matchesSearch(book, "salon")).toBe(false);
    expect(matchesSearch(book, "salon", "Maison › Salon › Étagère A")).toBe(true);
    expect(matchesSearch(book, "maison étagère", "Maison › Salon › Étagère A")).toBe(true);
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
    const book = createBook({ id: "b1", libraryId: "l1", title: "  Dune  ", type: "novel" }, TODAY);
    expect(book).toEqual({
      id: "b1",
      libraryId: "l1",
      title: "Dune",
      author: "",
      isbn: null,
      type: "novel",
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
    expect(createBook({ id: "b1", libraryId: "l1", title: "Livre", type: "novel", status: "reading" }, TODAY)).toMatchObject({
      addedOn: TODAY,
      startedOn: TODAY,
      finishedOn: null,
    });
    expect(createBook({ id: "b2", libraryId: "l1", title: "Livre", type: "novel", status: "read" }, TODAY)).toMatchObject({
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
        type: "novel",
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
        type: "essay",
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
      type: "essay",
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
  it("valide les types de livres", () => {
    expect(isBookType("novel")).toBe(true);
    expect(isBookType("comic")).toBe(true);
    expect(isBookType("manga")).toBe(true);
    expect(isBookType("essay")).toBe(true);
    expect(isBookType("other")).toBe(true);
    expect(isBookType("film")).toBe(false);
    expect(isBookType(42)).toBe(false);
    expect(isBookType(null)).toBe(false);
  });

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
