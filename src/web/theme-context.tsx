import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ACCENT_OPTIONS,
  BUILTIN_THEME_IDS,
  BUILTIN_THEMES,
  DEFAULT_THEME_PREFERENCES,
  MAX_CUSTOM_THEMES,
  MAX_THEME_NAME_LENGTH,
  applyTheme,
  activeThemeForPreferences,
  loadThemePreferences,
  sanitizeThemePreferences,
  saveThemePreferences,
  themesForPreferences,
  type AccentId,
  type BaseThemeId,
  type ThemeDefinition,
  type ThemePreferences,
} from "./themes.js";
import type { LibraryApi } from "./api.js";

export interface CustomThemeInput {
  readonly name: string;
  readonly baseId: BaseThemeId;
  readonly accentId: AccentId;
}

export interface ThemeContextValue {
  readonly preferences: ThemePreferences;
  readonly themes: readonly ThemeDefinition[];
  readonly theme: ThemeDefinition;
  readonly selectTheme: (themeId: string) => void;
  readonly createCustomTheme: (input: CustomThemeInput) => string | null;
  readonly updateCustomTheme: (themeId: string, input: CustomThemeInput) => boolean;
  readonly deleteCustomTheme: (themeId: string) => void;
}

const defaultThemes = themesForPreferences(DEFAULT_THEME_PREFERENCES);
const defaultValue: ThemeContextValue = {
  preferences: DEFAULT_THEME_PREFERENCES,
  themes: defaultThemes,
  theme: BUILTIN_THEMES.carnet,
  selectTheme: () => undefined,
  createCustomTheme: () => null,
  updateCustomTheme: () => false,
  deleteCustomTheme: () => undefined,
};

const ThemeContext = createContext<ThemeContextValue>(defaultValue);

function normalizeName(name: string): string {
  return name.trim().slice(0, MAX_THEME_NAME_LENGTH);
}

function themeId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `custom-${uuid ?? Math.random().toString(36).slice(2)}`;
}

export function ThemeProvider({
  userId,
  api,
  children,
}: {
  readonly userId: string;
  readonly api?: LibraryApi | undefined;
  readonly children: ReactNode;
}) {
  const [preferences, setPreferences] = useState<ThemePreferences>(() =>
    loadThemePreferences(window.localStorage, userId),
  );

  useEffect(() => {
    setPreferences(loadThemePreferences(window.localStorage, userId));
  }, [userId]);

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    void api
      .getThemePreferences()
      .then((remote) => {
        if (cancelled) return;
        const loaded = sanitizeThemePreferences(remote);
        setPreferences(loaded);
        saveThemePreferences(window.localStorage, userId, loaded);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [api, userId]);

  const themes = useMemo(() => themesForPreferences(preferences), [preferences]);
  const theme = useMemo(() => activeThemeForPreferences(preferences), [preferences]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(
    () => () => {
      applyTheme(BUILTIN_THEMES.carnet);
    },
    [],
  );

  const commit = useCallback(
    (next: ThemePreferences): void => {
      setPreferences(next);
      saveThemePreferences(window.localStorage, userId, next);
      void api?.updateThemePreferences(next).catch(() => undefined);
    },
    [api, userId],
  );

  const selectTheme = useCallback(
    (themeIdToSelect: string): void => {
      if (!themes.some((candidate) => candidate.id === themeIdToSelect)) return;
      if (preferences.activeThemeId === themeIdToSelect) return;
      commit({ ...preferences, activeThemeId: themeIdToSelect });
    },
    [commit, preferences, themes],
  );

  const createCustomTheme = useCallback(
    (input: CustomThemeInput): string | null => {
      const name = normalizeName(input.name);
      if (
        name === "" ||
        preferences.customThemes.length >= MAX_CUSTOM_THEMES ||
        BUILTIN_THEME_IDS.some(
          (builtInId) =>
            BUILTIN_THEMES[builtInId].name.toLocaleLowerCase() === name.toLocaleLowerCase(),
        ) ||
        preferences.customThemes.some(
          (candidate) => candidate.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
        )
      ) {
        return null;
      }
      const id = themeId();
      const next: ThemePreferences = {
        activeThemeId: id,
        customThemes: [
          ...preferences.customThemes,
          { id, name, baseId: input.baseId, accentId: input.accentId },
        ],
      };
      commit(next);
      return id;
    },
    [commit, preferences.customThemes],
  );

  const updateCustomTheme = useCallback(
    (id: string, input: CustomThemeInput): boolean => {
      const name = normalizeName(input.name);
      const existing = preferences.customThemes.find((candidate) => candidate.id === id);
      if (
        !existing ||
        name === "" ||
        BUILTIN_THEME_IDS.some(
          (builtInId) =>
            BUILTIN_THEMES[builtInId].name.toLocaleLowerCase() === name.toLocaleLowerCase(),
        ) ||
        preferences.customThemes.some(
          (candidate) =>
            candidate.id !== id &&
            candidate.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
        )
      ) {
        return false;
      }
      commit({
        ...preferences,
        customThemes: preferences.customThemes.map((candidate) =>
          candidate.id === id
            ? { id, name, baseId: input.baseId, accentId: input.accentId }
            : candidate,
        ),
      });
      return true;
    },
    [commit, preferences],
  );

  const deleteCustomTheme = useCallback(
    (id: string): void => {
      const target = preferences.customThemes.find((candidate) => candidate.id === id);
      if (!target) return;
      const remaining = preferences.customThemes.filter((candidate) => candidate.id !== id);
      const activeThemeId =
        preferences.activeThemeId === id ? target.baseId : preferences.activeThemeId;
      commit({ activeThemeId, customThemes: remaining });
    },
    [commit, preferences],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      preferences,
      themes,
      theme,
      selectTheme,
      createCustomTheme,
      updateCustomTheme,
      deleteCustomTheme,
    }),
    [createCustomTheme, deleteCustomTheme, preferences, selectTheme, theme, themes, updateCustomTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export {
  ACCENT_OPTIONS,
  BUILTIN_THEME_IDS,
  BUILTIN_THEMES,
  MAX_CUSTOM_THEMES,
  MAX_THEME_NAME_LENGTH,
};
