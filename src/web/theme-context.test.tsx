// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "./theme-context.js";
import type { LibraryApi } from "./api.js";
import {
  MAX_CUSTOM_THEMES,
  themeStorageKey,
  type CustomThemeDefinition,
  type ThemePreferences,
} from "./themes.js";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function wrapper(userId: string, api?: LibraryApi) {
  return function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <ThemeProvider userId={userId} api={api}>
        {children}
      </ThemeProvider>
    );
  };
}

const CUSTOM: CustomThemeDefinition = {
  id: "custom-1",
  name: "Lecture",
  baseId: "clair",
  accentId: "encre",
};

const PREFERENCES: ThemePreferences = {
  activeThemeId: "custom-1",
  customThemes: [CUSTOM],
};

describe("ThemeProvider", () => {
  it("fournit des actions inoffensives sans fournisseur", () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme.id).toBe("carnet");
    act(() => {
      result.current.selectTheme("clair");
      expect(result.current.createCustomTheme({ name: "Perso", baseId: "clair", accentId: "baie" })).toBeNull();
      expect(
        result.current.updateCustomTheme("custom-1", {
          name: "Perso",
          baseId: "clair",
          accentId: "baie",
        }),
      ).toBe(false);
      result.current.deleteCustomTheme("custom-1");
    });
    expect(result.current.theme.id).toBe("carnet");
  });

  it("charge les préférences du compte et applique le thème", () => {
    window.localStorage.setItem(themeStorageKey("u1"), JSON.stringify(PREFERENCES));
    const { result, rerender } = renderHook(() => useTheme(), {
      wrapper: wrapper("u1"),
    });
    expect(result.current.theme.id).toBe("custom-1");
    expect(document.documentElement.dataset.theme).toBe("custom");

    rerender();
    expect(result.current.theme.name).toBe("Lecture");
  });

  it("ignore une sélection invalide ou déjà active", () => {
    const { result } = renderHook(() => useTheme(), { wrapper: wrapper("u1") });
    act(() => {
      result.current.selectTheme("absent");
      result.current.selectTheme("carnet");
    });
    expect(result.current.preferences.activeThemeId).toBe("carnet");
  });

  it("refuse les doublons, les noms intégrés et la limite de thèmes", () => {
    window.localStorage.setItem(themeStorageKey("u1"), JSON.stringify(PREFERENCES));
    const { result } = renderHook(() => useTheme(), { wrapper: wrapper("u1") });
    act(() => {
      expect(result.current.createCustomTheme({ name: "Clair", baseId: "clair", accentId: "encre" })).toBeNull();
      expect(result.current.createCustomTheme({ name: "Lecture", baseId: "clair", accentId: "encre" })).toBeNull();
      expect(result.current.createCustomTheme({ name: "  ", baseId: "clair", accentId: "encre" })).toBeNull();
    });

    const full = Array.from({ length: MAX_CUSTOM_THEMES }, (_, index) => ({
      id: `custom-${index}`,
      name: `Thème ${index}`,
      baseId: "clair" as const,
      accentId: "encre" as const,
    }));
    window.localStorage.setItem(
      themeStorageKey("u1"),
      JSON.stringify({ activeThemeId: "carnet", customThemes: full }),
    );
    const fullHook = renderHook(() => useTheme(), { wrapper: wrapper("u1") });
    act(() => {
      expect(
        fullHook.result.current.createCustomTheme({
          name: "Encore un",
          baseId: "clair",
          accentId: "encre",
        }),
      ).toBeNull();
    });
  });

  it("met à jour et supprime les thèmes personnels, y compris le thème actif", () => {
    window.localStorage.setItem(themeStorageKey("u1"), JSON.stringify(PREFERENCES));
    const { result } = renderHook(() => useTheme(), { wrapper: wrapper("u1") });
    act(() => {
      expect(result.current.updateCustomTheme("absent", { name: "Absent", baseId: "clair", accentId: "encre" })).toBe(false);
      expect(result.current.updateCustomTheme("custom-1", { name: "Clair", baseId: "sombre", accentId: "baie" })).toBe(false);
      expect(result.current.updateCustomTheme("custom-1", { name: "Lecture", baseId: "sombre", accentId: "baie" })).toBe(true);
    });
    expect(result.current.preferences.customThemes[0]).toMatchObject({
      id: "custom-1",
      name: "Lecture",
      baseId: "sombre",
      accentId: "baie",
    });

    act(() => {
      result.current.deleteCustomTheme("absent");
      result.current.deleteCustomTheme("custom-1");
    });
    expect(result.current.preferences.customThemes).toEqual([]);
    expect(result.current.preferences.activeThemeId).toBe("sombre");
  });

  it("recharge les préférences quand le compte change", () => {
    window.localStorage.setItem(themeStorageKey("u1"), JSON.stringify(PREFERENCES));
    const { result, rerender } = renderHook(() => useTheme(), {
      wrapper: wrapper("u1"),
    });
    expect(result.current.theme.id).toBe("custom-1");
    rerender();

    const other = renderHook(() => useTheme(), { wrapper: wrapper("u2") });
    expect(other.result.current.theme.id).toBe("carnet");
  });

  it("lit et enregistre les préférences via l'API du compte", async () => {
    const getThemePreferences = vi.fn(async () => PREFERENCES);
    const updateThemePreferences = vi.fn(async (preferences: ThemePreferences) => preferences);
    const api = { getThemePreferences, updateThemePreferences } as unknown as LibraryApi;
    const { result } = renderHook(() => useTheme(), {
      wrapper: wrapper("u1", api),
    });
    await waitFor(() => expect(result.current.theme.id).toBe("custom-1"));
    expect(await getThemePreferences.mock.results[0]?.value).toEqual(PREFERENCES);
    await act(async () => {
      result.current.selectTheme("clair");
    });
    expect(updateThemePreferences).toHaveBeenCalledWith({
      activeThemeId: "clair",
      customThemes: PREFERENCES.customThemes,
    });
  });

  it("reste utilisable si la synchronisation distante échoue", async () => {
    const api = {
      getThemePreferences: vi.fn(async () => {
        throw new Error("Hors ligne");
      }),
      updateThemePreferences: vi.fn(async () => {
        throw new Error("Hors ligne");
      }),
    } as unknown as LibraryApi;
    const { result } = renderHook(() => useTheme(), {
      wrapper: wrapper("u1", api),
    });
    await waitFor(() => expect(result.current.theme.id).toBe("carnet"));
    await act(async () => {
      result.current.selectTheme("clair");
    });
    expect(result.current.theme.id).toBe("clair");
  });
});
