import { describe, expect, it } from "vitest";
import {
  compactIsbn,
  isbnFromBarcode,
  isValidIsbn10,
  isValidIsbn13,
  normalizeIsbn,
} from "./isbn.js";

describe("ISBN", () => {
  it("reconnaît les ISBN-13 valides, avec ou sans séparateurs", () => {
    expect(isValidIsbn13("9782070368228")).toBe(true);
    expect(isValidIsbn13("978-2-07-036822-8")).toBe(true);
    expect(isValidIsbn13(" 979 10 3230 596 6 ")).toBe(true);
    expect(compactIsbn("978-2-07-036822-8")).toBe("9782070368228");
  });

  it("reconnaît les ISBN-10 valides, y compris la clé X", () => {
    expect(isValidIsbn10("207036822X")).toBe(true);
    expect(isValidIsbn10("2-07-036822-x")).toBe(true);
    expect(isValidIsbn10("2070368221")).toBe(false);
  });

  it("refuse une clé de contrôle, un préfixe ou une longueur invalides", () => {
    expect(isValidIsbn13("9782070368229")).toBe(false);
    expect(isValidIsbn13("9772070368228")).toBe(false);
    expect(isValidIsbn13("9790203040507")).toBe(false);
    expect(isValidIsbn13("978207036822")).toBe(false);
    expect(isValidIsbn10("207036822")).toBe(false);
    expect(isValidIsbn10("20703682XX")).toBe(false);
    expect(normalizeIsbn("Dune")).toBeNull();
  });

  it("normalise un ISBN-10 ou ISBN-13 valide et rien d'autre", () => {
    expect(normalizeIsbn(" 2 07 036822 x ")).toBe("207036822X");
    expect(normalizeIsbn("978-2-07-036822-8")).toBe("9782070368228");
    expect(normalizeIsbn("978-2-07-036822-9")).toBeNull();
    expect(normalizeIsbn("")).toBeNull();
  });

  it("ne retient que les EAN-13 978/979 lisibles par la caméra", () => {
    expect(isbnFromBarcode("9782070368228")).toBe("9782070368228");
    expect(isbnFromBarcode("978-2-07-036822-8")).toBe("9782070368228");
    expect(isbnFromBarcode("9791032305966")).toBe("9791032305966");
    expect(isbnFromBarcode("9790203040507")).toBeNull();
    expect(isbnFromBarcode("207036822X")).toBeNull();
    expect(isbnFromBarcode("9772070368228")).toBeNull();
    expect(isbnFromBarcode("9782070368229")).toBeNull();
  });
});
