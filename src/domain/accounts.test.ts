import { describe, expect, it } from "vitest";
import {
  canManageLibrary,
  createLibrary,
  createUser,
  normalizeDisplayName,
  normalizeEmail,
  normalizeLibraryName,
  pickDefaultLibraryId,
  renameLibrary,
  sameLibraryName,
} from "./accounts.js";
import type { Library } from "./types.js";

const CREATED_AT = "2026-12-26T09:00:00.000Z";

describe("normalisation des comptes", () => {
  it("normalise les emails", () => {
    expect(normalizeEmail("  Camus@Exemple.FR ")).toBe("camus@exemple.fr");
  });

  it("nettoie les noms d'affichage et de bibliothèque", () => {
    expect(normalizeDisplayName("  Albert   Camus  ")).toBe("Albert Camus");
    expect(normalizeDisplayName("E\u0301lodie")).toBe("Élodie");
    expect(normalizeLibraryName("  Mes   classiques ")).toBe("Mes classiques");
  });

  it("compare les noms de bibliothèque sans tenir compte de la casse", () => {
    expect(sameLibraryName("Mes classiques", "  mes   CLASSIQUES ")).toBe(true);
    expect(sameLibraryName("Romans", "BD")).toBe(false);
  });
});

describe("createUser", () => {
  it("crée un utilisateur normalisé sans secret", () => {
    const user = createUser(
      { id: "u1", email: "  Camus@Exemple.FR ", displayName: "  Albert   Camus " },
      CREATED_AT,
    );
    expect(user).toEqual({
      id: "u1",
      email: "camus@exemple.fr",
      displayName: "Albert Camus",
      createdAt: CREATED_AT,
    });
    expect("passwordHash" in user).toBe(false);
  });
});

describe("bibliothèques", () => {
  const library: Library = {
    id: "l1",
    ownerId: "u1",
    name: "Romans",
    createdAt: CREATED_AT,
  };

  it("crée une bibliothèque rattachée à son propriétaire", () => {
    expect(
      createLibrary({ id: "l1", ownerId: "u1", name: "  Mes   romans " }, CREATED_AT),
    ).toEqual({ ...library, name: "Mes romans" });
  });

  it("renomme une bibliothèque et retourne le même objet si le nom ne change pas", () => {
    expect(renameLibrary(library, "  Classiques ")).toEqual({ ...library, name: "Classiques" });
    expect(renameLibrary(library, "  Romans  ")).toBe(library);
  });

  it("réserve la gestion au propriétaire", () => {
    expect(canManageLibrary("owner")).toBe(true);
    expect(canManageLibrary("member")).toBe(false);
  });

  it("choisit la bibliothèque par défaut, sinon la première accessible", () => {
    expect(
      pickDefaultLibraryId([
        { id: "l1", isDefault: false },
        { id: "l2", isDefault: true },
        { id: "l3", isDefault: false },
      ]),
    ).toBe("l2");
    expect(pickDefaultLibraryId([{ id: "l1", isDefault: false }])).toBe("l1");
    expect(pickDefaultLibraryId([])).toBeNull();
  });
});
