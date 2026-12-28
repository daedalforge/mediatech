import { describe, expect, it } from "vitest";
import { libraryDisplayName } from "./library-labels.js";

describe("nom affiché d'une bibliothèque", () => {
  it("garde le nom seul pour une bibliothèque possédée", () => {
    expect(
      libraryDisplayName({ name: "Mon carnet", role: "owner", ownerName: "Alex" }),
    ).toBe("Mon carnet");
  });

  it("précise le propriétaire pour une bibliothèque partagée", () => {
    expect(
      libraryDisplayName({ name: "Mon carnet", role: "member", ownerName: "Camille" }),
    ).toBe("Mon carnet (Camille)");
  });
});
