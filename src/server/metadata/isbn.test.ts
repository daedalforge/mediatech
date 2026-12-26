import { describe, expect, it } from "vitest";
import { normalizedIsbnQuery } from "./isbn.js";

describe("normalizedIsbnQuery", () => {
  it("normalise les ISBN-10 et ISBN-13 avec espaces ou tirets", () => {
    expect(normalizedIsbnQuery("978-2-505-12334-7")).toBe("9782505123347");
    expect(normalizedIsbnQuery(" 2 505 12334 x ")).toBe("250512334X");
  });

  it("ne reconnaît pas les autres chaînes", () => {
    expect(normalizedIsbnQuery("Dune")).toBeNull();
    expect(normalizedIsbnQuery("978250512334")).toBeNull();
    expect(normalizedIsbnQuery("97825051233470")).toBeNull();
  });
});
