import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  changeReadingStatus,
  isBookType,
  isRating,
  isReadingStatus,
  readingSummary,
  setRating,
  setReview,
} from "./library.js";
import type { Book } from "./types.js";

const TODAY = "2026-12-25";

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: "b1",
    title: "Dune",
    author: "Frank Herbert",
    type: "novel",
    status: "to-read",
    rating: null,
    review: null,
    addedOn: "2024-02-14",
    startedOn: null,
    finishedOn: null,
    ...overrides,
  };
}

describe("changeReadingStatus", () => {
  it("retourne le même livre quand le statut ne change pas", () => {
    const book = makeBook();
    assert.equal(changeReadingStatus(book, "to-read", TODAY), book);
  });

  it("passe de À lire à En cours et date le début", () => {
    const book = makeBook();
    const updated = changeReadingStatus(book, "reading", TODAY);
    assert.equal(updated.status, "reading");
    assert.equal(updated.startedOn, TODAY);
    assert.equal(updated.finishedOn, null);
    assert.equal(updated.addedOn, "2024-02-14");
    assert.equal(book.status, "to-read");
    assert.equal(book.startedOn, null);
  });

  it("passe de En cours à Lu en conservant la date de début", () => {
    const book = makeBook({ status: "reading", startedOn: "2026-12-01" });
    const updated = changeReadingStatus(book, "read", TODAY);
    assert.equal(updated.status, "read");
    assert.equal(updated.startedOn, "2026-12-01");
    assert.equal(updated.finishedOn, TODAY);
  });

  it("passe directement de À lire à Lu avec seulement une date de fin", () => {
    const book = makeBook();
    const updated = changeReadingStatus(book, "read", TODAY);
    assert.equal(updated.status, "read");
    assert.equal(updated.startedOn, null);
    assert.equal(updated.finishedOn, TODAY);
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
    assert.equal(updated.status, "reading");
    assert.equal(updated.startedOn, TODAY);
    assert.equal(updated.finishedOn, null);
    assert.equal(updated.rating, 5);
    assert.equal(updated.review, "Relu avec plaisir.");
  });

  it("efface les dates en repassant à À lire", () => {
    const reading = makeBook({ status: "reading", startedOn: "2026-12-01" });
    const back = changeReadingStatus(reading, "to-read", TODAY);
    assert.equal(back.status, "to-read");
    assert.equal(back.startedOn, null);
    assert.equal(back.finishedOn, null);

    const read = makeBook({
      status: "read",
      startedOn: "2026-12-01",
      finishedOn: "2026-12-10",
    });
    const reread = changeReadingStatus(read, "to-read", TODAY);
    assert.equal(reread.startedOn, null);
    assert.equal(reread.finishedOn, null);
  });

  it("conserve la note et l'avis lors d'un changement de statut", () => {
    const book = makeBook({ rating: 4, review: "Une lecture marquante." });
    const updated = changeReadingStatus(book, "reading", TODAY);
    assert.equal(updated.rating, 4);
    assert.equal(updated.review, "Une lecture marquante.");
  });
});

describe("garde-fous de type", () => {
  it("valide les types de livres", () => {
    assert.equal(isBookType("novel"), true);
    assert.equal(isBookType("comic"), true);
    assert.equal(isBookType("manga"), true);
    assert.equal(isBookType("essay"), true);
    assert.equal(isBookType("other"), true);
    assert.equal(isBookType("film"), false);
    assert.equal(isBookType(42), false);
    assert.equal(isBookType(null), false);
  });

  it("valide les statuts de lecture", () => {
    assert.equal(isReadingStatus("to-read"), true);
    assert.equal(isReadingStatus("reading"), true);
    assert.equal(isReadingStatus("read"), true);
    assert.equal(isReadingStatus("finished"), false);
    assert.equal(isReadingStatus(2), false);
  });

  it("valide les notes de 1 à 5", () => {
    for (const value of [1, 2, 3, 4, 5]) assert.equal(isRating(value), true);
    for (const value of [0, 6, 3.5, -1, "4", null, undefined, Number.NaN]) {
      assert.equal(isRating(value), false);
    }
  });
});

describe("setRating", () => {
  it("pose une note et l'efface avec null", () => {
    const book = makeBook();
    const rated = setRating(book, 4);
    assert.equal(rated.rating, 4);
    assert.equal(book.rating, null);
    assert.equal(setRating(rated, null).rating, null);
  });

  it("retourne le même objet si la note est inchangée", () => {
    const book = makeBook({ rating: 3 });
    assert.equal(setRating(book, 3), book);
  });
});

describe("setReview", () => {
  it("nettoie, enregistre et efface un avis", () => {
    const book = makeBook();
    const reviewed = setReview(book, "  Un très bon livre.  ");
    assert.equal(reviewed.review, "Un très bon livre.");
    assert.equal(book.review, null);
    assert.equal(setReview(reviewed, "   ").review, null);
    assert.equal(setReview(reviewed, null).review, null);
  });

  it("retourne le même objet si l'avis est inchangé", () => {
    const book = makeBook({ review: "Bien" });
    assert.equal(setReview(book, " Bien "), book);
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
    assert.deepEqual(readingSummary(books), { total: 4, toRead: 1, reading: 1, read: 2 });
  });

  it("retourne des zéros pour une liste vide", () => {
    assert.deepEqual(readingSummary([]), { total: 0, toRead: 0, reading: 0, read: 0 });
  });
});
