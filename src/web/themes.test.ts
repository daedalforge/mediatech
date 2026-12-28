// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  ACCENT_OPTIONS,
  BUILTIN_THEME_IDS,
  BUILTIN_THEMES,
  DEFAULT_THEME_PREFERENCES,
  MAX_CUSTOM_THEMES,
  MAX_THEME_NAME_LENGTH,
  activeThemeForPreferences,
  applyTheme,
  customThemeToDefinition,
  deriveCustomTokens,
  findTheme,
  loadThemePreferences,
  saveThemePreferences,
  sanitizeThemePreferences,
  themeForUser,
  themeStorageKey,
  themesForPreferences,
  type AccentId,
  type BaseThemeId,
  type CustomThemeDefinition,
  type ThemePreferences,
  type ThemeStorage,
} from "./themes.js";

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage & {
  readonly values: Map<string, string>;
} {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

const CUSTOM: CustomThemeDefinition = {
  id: "custom-1",
  name: "Lecture du soir",
  baseId: "sombre",
  accentId: "baie",
};

const PREFERENCES: ThemePreferences = {
  activeThemeId: "custom-1",
  customThemes: [CUSTOM],
};

describe("thèmes — définitions", () => {
  it("expose les quatre thèmes, leurs illustrations et les accents", () => {
    expect(BUILTIN_THEME_IDS).toEqual(["carnet", "clair", "sombre", "hiver"]);
    expect(ACCENT_OPTIONS.length).toBeGreaterThan(4);
    for (const id of BUILTIN_THEME_IDS) {
      const theme = BUILTIN_THEMES[id];
      expect(theme.id).toBe(id);
      expect(theme.headerArt).toMatch(/^\/theme-art\/.+\.svg$/);
      expect(theme.tokens.bg).toMatch(/^#/);
      expect(theme.headerArtLabel.length).toBeGreaterThan(10);
    }
    expect(BUILTIN_THEMES.sombre.mode).toBe("dark");
  });

  it("dérive les tokens d'un thème personnel et refuse une base inconnue", () => {
    const light = deriveCustomTokens(BUILTIN_THEMES.clair.tokens, "#8D3D4C", "light");
    const dark = deriveCustomTokens(BUILTIN_THEMES.sombre.tokens, "#8D3D4C", "dark");
    expect(light.accent).toMatch(/^#/);
    expect(dark.accent).toMatch(/^#/);
    expect(light.accentHover).not.toBe(light.accent);
    expect(light.accentSoft).not.toBe(light.surface);
    expect(light.focus).toBe(light.accentText);

    const custom = customThemeToDefinition(CUSTOM);
    expect(custom).toMatchObject({
      id: "custom-1",
      name: "Lecture du soir",
      tag: "Personnel",
      builtIn: false,
      baseId: "sombre",
      accentId: "baie",
    });
    expect(custom?.headerArt).toBe(BUILTIN_THEMES.sombre.headerArt);

    expect(
      customThemeToDefinition({ ...CUSTOM, baseId: "inconnue" as BaseThemeId }),
    ).toBeNull();
    expect(
      customThemeToDefinition({ ...CUSTOM, accentId: "inconnu" as AccentId }),
    ).toBeNull();
  });

  it("résout les listes et le thème actif, avec repli sur Carnet", () => {
    const themes = themesForPreferences(PREFERENCES);
    expect(themes.map((theme) => theme.id)).toEqual([
      ...BUILTIN_THEME_IDS,
      "custom-1",
    ]);
    expect(findTheme(PREFERENCES, "custom-1")?.name).toBe("Lecture du soir");
    expect(findTheme(PREFERENCES, "absent")).toBeNull();
    expect(activeThemeForPreferences(PREFERENCES).id).toBe("custom-1");
    expect(
      activeThemeForPreferences({ activeThemeId: "absent", customThemes: [] }),
    ).toBe(BUILTIN_THEMES.carnet);
    expect(themeForUser(PREFERENCES, "absent").id).toBe("custom-1");
    expect(themesForPreferences(DEFAULT_THEME_PREFERENCES)).toHaveLength(4);
  });
});

describe("thèmes — préférences et stockage", () => {
  it("nettoie les préférences, les noms, les doublons et les entrées invalides", () => {
    expect(sanitizeThemePreferences(null)).toBe(DEFAULT_THEME_PREFERENCES);
    expect(sanitizeThemePreferences({})).toEqual({
      activeThemeId: "carnet",
      customThemes: [],
    });
    expect(
      sanitizeThemePreferences({
        activeThemeId: "clair",
        customThemes: "pas un tableau",
      }),
    ).toEqual({ activeThemeId: "clair", customThemes: [] });
    expect(
      sanitizeThemePreferences({
        activeThemeId: "  ",
        customThemes: [
          CUSTOM,
          { ...CUSTOM, name: "Doublon" },
          { ...CUSTOM, id: "carnet", name: "Collision" },
          { ...CUSTOM, id: "custom-2", name: "Base invalide", baseId: "autre" },
          { ...CUSTOM, id: "custom-3", name: "Accent invalide", accentId: "autre" },
          { ...CUSTOM, id: "", name: "Sans id" },
          { ...CUSTOM, id: "custom-4", name: "   " },
        ],
      }),
    ).toEqual({
      activeThemeId: "carnet",
      customThemes: [CUSTOM],
    });

    const longName = "x".repeat(MAX_THEME_NAME_LENGTH + 10);
    expect(
      sanitizeThemePreferences({
        activeThemeId: "custom-1",
        customThemes: [{ ...CUSTOM, name: longName }],
      }).customThemes[0]?.name,
    ).toHaveLength(MAX_THEME_NAME_LENGTH);

    const many = Array.from({ length: MAX_CUSTOM_THEMES + 3 }, (_, index) => ({
      ...CUSTOM,
      id: `custom-${index}`,
      name: `Thème ${index}`,
    }));
    expect(
      sanitizeThemePreferences({ activeThemeId: "carnet", customThemes: many }).customThemes,
    ).toHaveLength(MAX_CUSTOM_THEMES);
  });

  it("charge et enregistre par compte, avec repli si le stockage est illisible", () => {
    const storage = memoryStorage();
    expect(loadThemePreferences(storage, "u1")).toBe(DEFAULT_THEME_PREFERENCES);
    saveThemePreferences(storage, "u1", PREFERENCES);
    expect(storage.getItem(themeStorageKey("u1"))).toContain("custom-1");
    expect(loadThemePreferences(storage, "u1")).toEqual(PREFERENCES);
    expect(loadThemePreferences(storage, "u2")).toBe(DEFAULT_THEME_PREFERENCES);

    const broken = memoryStorage({ [themeStorageKey("u1")]: "{oops" });
    expect(loadThemePreferences(broken, "u1")).toBe(DEFAULT_THEME_PREFERENCES);

    const failing: ThemeStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("Stockage indisponible");
      },
    };
    expect(() => saveThemePreferences(failing, "u1", PREFERENCES)).not.toThrow();
  });
});

describe("thèmes — application CSS", () => {
  it("applique les variables historiques et les variables du thème", () => {
    const root = document.createElement("div");
    applyTheme(BUILTIN_THEMES.clair, root);
    expect(root.style.getPropertyValue("--paper")).toBe(BUILTIN_THEMES.clair.tokens.bg);
    expect(root.style.getPropertyValue("--surface")).toBe(
      BUILTIN_THEMES.clair.tokens.surface,
    );
    expect(root.style.getPropertyValue("--rail-bg")).toBe(
      BUILTIN_THEMES.clair.tokens.rail,
    );
    expect(root.style.getPropertyValue("--bg")).toBe(BUILTIN_THEMES.clair.tokens.bg);
    expect(root.style.getPropertyValue("--danger-ink")).toMatch(/^#/);
    expect(root.dataset.theme).toBe("clair");
    expect(root.style.colorScheme).toBe("light");

    const dark = customThemeToDefinition(CUSTOM);
    if (!dark) throw new Error("Thème personnel attendu.");
    applyTheme(dark, root);
    expect(root.dataset.theme).toBe("custom");
    expect(root.style.getPropertyValue("--accent")).toBe(dark.tokens.accent);
    expect(root.style.colorScheme).toBe("dark");
  });
});
