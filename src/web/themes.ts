/**
 * Thèmes visuels du carnet.
 *
 * Les tokens sont volontairement indépendants des composants : ils sont
 * appliqués comme variables CSS sur la racine, puis consommés par la feuille
 * de style existante. La préférence est mémorisée par compte dans le
 * navigateur ; les thèmes personnels sont dérivés d'une base claire ou sombre.
 */

export type ThemeMode = "light" | "dark";
export type BuiltinThemeId = "carnet" | "clair" | "sombre" | "hiver";
export type BaseThemeId = "clair" | "sombre";
export type AccentId =
  | "encre"
  | "foret"
  | "glacier"
  | "baie"
  | "ambre"
  | "prune"
  | "olive"
  | "graphite";

export const BUILTIN_THEME_IDS = ["carnet", "clair", "sombre", "hiver"] as const;
export const BASE_THEME_IDS = ["clair", "sombre"] as const;
export const DEFAULT_THEME_ID: BuiltinThemeId = "carnet";
export const MAX_CUSTOM_THEMES = 20;
export const MAX_THEME_NAME_LENGTH = 32;

export interface ThemeTokens {
  readonly bg: string;
  readonly bgDeep: string;
  readonly surface: string;
  readonly surface2: string;
  readonly surface3: string;
  readonly ink: string;
  readonly ink2: string;
  readonly ink3: string;
  readonly line: string;
  readonly lineStrong: string;
  readonly accent: string;
  readonly accentHover: string;
  readonly accentInk: string;
  readonly accentText: string;
  readonly accentSoft: string;
  readonly brass: string;
  readonly brassInk: string;
  readonly rail: string;
  readonly rail2: string;
  readonly railInk: string;
  readonly railInk2: string;
  readonly railLine: string;
  readonly railHover: string;
  readonly railSelected: string;
  readonly railAccent: string;
  readonly focus: string;
  readonly danger: string;
  readonly dangerSoft: string;
  readonly toreadFg: string;
  readonly toreadBg: string;
  readonly readingFg: string;
  readonly readingBg: string;
  readonly readFg: string;
  readonly readBg: string;
  readonly shadow: string;
  readonly shadowSoft: string;
  readonly scrim: string;
}

export interface ThemeDefinition {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  readonly description: string;
  readonly mode: ThemeMode;
  readonly builtIn: boolean;
  readonly baseId?: BaseThemeId;
  readonly accentId?: AccentId;
  readonly accentName?: string;
  readonly accentHex?: string;
  readonly tokens: ThemeTokens;
  readonly headerArt: string;
  readonly headerArtLabel: string;
}

export interface AccentOption {
  readonly id: AccentId;
  readonly name: string;
  readonly hex: string;
}

export const ACCENT_OPTIONS: readonly AccentOption[] = [
  { id: "encre", name: "Encre", hex: "#2F5E82" },
  { id: "foret", name: "Forêt", hex: "#2A5A44" },
  { id: "glacier", name: "Glacier", hex: "#2C6471" },
  { id: "baie", name: "Baie", hex: "#8D3D4C" },
  { id: "ambre", name: "Ambre", hex: "#96621D" },
  { id: "prune", name: "Prune", hex: "#5F427F" },
  { id: "olive", name: "Olive", hex: "#5A662F" },
  { id: "graphite", name: "Graphite", hex: "#46545B" },
];

export interface CustomThemeDefinition {
  readonly id: string;
  readonly name: string;
  readonly baseId: BaseThemeId;
  readonly accentId: AccentId;
}

export interface ThemePreferences {
  readonly activeThemeId: string;
  readonly customThemes: readonly CustomThemeDefinition[];
}

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  activeThemeId: DEFAULT_THEME_ID,
  customThemes: [],
};

const CARNET_TOKENS: ThemeTokens = {
  bg: "#F0ECE2",
  bgDeep: "#E7E0D2",
  surface: "#FCFAF4",
  surface2: "#F4EFE4",
  surface3: "#E9E2D6",
  ink: "#1B241F",
  ink2: "#465047",
  ink3: "#5F675E",
  line: "#DBD4C5",
  lineStrong: "#C6BDAB",
  accent: "#1F4A3D",
  accentHover: "#17382F",
  accentInk: "#FBF6EA",
  accentText: "#1F4A3D",
  accentSoft: "#E3EDE7",
  brass: "#B18543",
  brassInk: "#2E210B",
  rail: "#15382F",
  rail2: "#1A4238",
  railInk: "#F4EFE3",
  railInk2: "#C2CFC3",
  railLine: "rgba(255,255,255,.14)",
  railHover: "rgba(255,255,255,.08)",
  railSelected: "rgba(255,255,255,.14)",
  railAccent: "#D7A65A",
  focus: "#1F4A3D",
  danger: "#913E31",
  dangerSoft: "#F4E6E2",
  toreadFg: "#625F58",
  toreadBg: "#EFEDE7",
  readingFg: "#8B5A12",
  readingBg: "#F7EEDC",
  readFg: "#35614B",
  readBg: "#E6EFE9",
  shadow: "0 30px 80px rgba(38,32,20,.16)",
  shadowSoft: "0 14px 34px rgba(38,32,20,.10)",
  scrim: "rgba(16,20,15,.48)",
};

const CLAIR_TOKENS: ThemeTokens = {
  bg: "#F2F5F4",
  bgDeep: "#E7ECE9",
  surface: "#FFFFFF",
  surface2: "#F6F8F7",
  surface3: "#EAF0EE",
  ink: "#15201C",
  ink2: "#3F4E46",
  ink3: "#5C6B64",
  line: "#DDE5E1",
  lineStrong: "#C3CEC8",
  accent: "#285A77",
  accentHover: "#1F475F",
  accentInk: "#FFFFFF",
  accentText: "#285A77",
  accentSoft: "#E2ECF2",
  brass: "#8E6D32",
  brassInk: "#2B1E08",
  rail: "#1E3442",
  rail2: "#274150",
  railInk: "#F3F7F8",
  railInk2: "#C4D2D9",
  railLine: "rgba(255,255,255,.15)",
  railHover: "rgba(255,255,255,.08)",
  railSelected: "rgba(255,255,255,.14)",
  railAccent: "#D7A85B",
  focus: "#285A77",
  danger: "#9B3E35",
  dangerSoft: "#F5E7E4",
  toreadFg: "#5E6863",
  toreadBg: "#EDF1EF",
  readingFg: "#845A14",
  readingBg: "#F8F0DE",
  readFg: "#2F6049",
  readBg: "#E4F0E9",
  shadow: "0 30px 80px rgba(20,35,32,.14)",
  shadowSoft: "0 14px 34px rgba(20,35,32,.09)",
  scrim: "rgba(14,24,20,.46)",
};

const SOMBRE_TOKENS: ThemeTokens = {
  bg: "#0F1417",
  bgDeep: "#0A0E10",
  surface: "#161D21",
  surface2: "#1D262B",
  surface3: "#253138",
  ink: "#EDF2F4",
  ink2: "#BECAD0",
  ink3: "#8E9DA5",
  line: "#2A363C",
  lineStrong: "#405058",
  accent: "#8CBEDD",
  accentHover: "#A4CEE7",
  accentInk: "#0C171D",
  accentText: "#9ACBE6",
  accentSoft: "#22333D",
  brass: "#D1AA6E",
  brassInk: "#21180A",
  rail: "#0B1114",
  rail2: "#101A1F",
  railInk: "#EDF3F6",
  railInk2: "#B2C3CB",
  railLine: "rgba(237,242,244,.14)",
  railHover: "rgba(237,242,244,.07)",
  railSelected: "rgba(237,242,244,.12)",
  railAccent: "#E0B777",
  focus: "#9ACBE6",
  danger: "#F0A69B",
  dangerSoft: "#3A2320",
  toreadFg: "#C4CDD1",
  toreadBg: "#2A3338",
  readingFg: "#F2C77A",
  readingBg: "#3A2F1D",
  readFg: "#9BD2B5",
  readBg: "#22382D",
  shadow: "0 34px 90px rgba(0,0,0,.48)",
  shadowSoft: "0 16px 38px rgba(0,0,0,.32)",
  scrim: "rgba(0,0,0,.62)",
};

const HIVER_TOKENS: ThemeTokens = {
  bg: "#E7F0F3",
  bgDeep: "#D7E7EC",
  surface: "#FBFDFE",
  surface2: "#F0F7F8",
  surface3: "#DDECEF",
  ink: "#0F2A34",
  ink2: "#34525E",
  ink3: "#506B76",
  line: "#D0E2E6",
  lineStrong: "#B0CCD3",
  accent: "#28606E",
  accentHover: "#1F4D58",
  accentInk: "#F7FCFD",
  accentText: "#28606E",
  accentSoft: "#D9EBEF",
  brass: "#A04747",
  brassInk: "#FFF7F5",
  rail: "#173A47",
  rail2: "#1F4856",
  railInk: "#F4FAFB",
  railInk2: "#C1D7DD",
  railLine: "rgba(255,255,255,.16)",
  railHover: "rgba(255,255,255,.08)",
  railSelected: "rgba(255,255,255,.14)",
  railAccent: "#E8C48A",
  focus: "#28606E",
  danger: "#9C3D39",
  dangerSoft: "#F7E7E4",
  toreadFg: "#586C72",
  toreadBg: "#E8F0F1",
  readingFg: "#865C16",
  readingBg: "#F7EEDC",
  readFg: "#2B5E55",
  readBg: "#DFEEEB",
  shadow: "0 30px 80px rgba(14,42,52,.14)",
  shadowSoft: "0 14px 34px rgba(14,42,52,.10)",
  scrim: "rgba(8,27,33,.46)",
};

export const BUILTIN_THEMES: Readonly<Record<BuiltinThemeId, ThemeDefinition>> = {
  carnet: {
    id: "carnet",
    name: "Carnet",
    tag: "Historique",
    description: "Papier ivoire, encre forêt et accents laiton.",
    mode: "light",
    builtIn: true,
    tokens: CARNET_TOKENS,
    headerArt: "/theme-art/carnet.svg",
    headerArtLabel: "Illustration d’en-tête : un fauteuil de lecture, un livre ouvert et une lampe.",
  },
  clair: {
    id: "clair",
    name: "Clair",
    tag: "Base claire",
    description: "Blanc calme, encre graphique et bleu encre.",
    mode: "light",
    builtIn: true,
    tokens: CLAIR_TOKENS,
    headerArt: "/theme-art/clair.svg",
    headerArtLabel: "Illustration d’en-tête : une fenêtre lumineuse, une plante et des livres.",
  },
  sombre: {
    id: "sombre",
    name: "Sombre",
    tag: "Base sombre",
    description: "Graphite froid, lumière douce et accents encre.",
    mode: "dark",
    builtIn: true,
    tokens: SOMBRE_TOKENS,
    headerArt: "/theme-art/sombre.svg",
    headerArtLabel: "Illustration d’en-tête : un livre ouvert sous une lampe, la nuit.",
  },
  hiver: {
    id: "hiver",
    name: "Hiver",
    tag: "Saison",
    description: "Papier givré, bleu de lac et une note de baie.",
    mode: "light",
    builtIn: true,
    tokens: HIVER_TOKENS,
    headerArt: "/theme-art/hiver.svg",
    headerArtLabel: "Illustration d’en-tête : des sapins enneigés, une lune et une maison éclairée.",
  },
};

const ACCENT_BY_ID = new Map(ACCENT_OPTIONS.map((accent) => [accent.id, accent]));

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [0, 2, 4].map((offset) => parseInt(clean.slice(offset, offset + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function rgbToHex([red, green, blue]: readonly [number, number, number]): string {
  return `#${[red, green, blue]
    .map((value) => Math.round(value).toString(16).padStart(2, "0"))
    .join("")}`;
}

function mixHex(first: string, second: string, amount: number): string {
  const a = hexToRgb(first);
  const b = hexToRgb(second);
  return rgbToHex(
    a.map((value, index) => value + (b[index]! - value) * amount) as [number, number, number],
  );
}

function relativeLuminance(hex: string): number {
  return hexToRgb(hex)
    .map((value) => {
      const channel = value / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    })
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0);
}

function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function ensureReadable(
  color: string,
  backgrounds: readonly string[],
  ratio = 4.5,
  mode: ThemeMode = "light",
): string {
  const directions = mode === "light" ? ["#000000", "#FFFFFF"] : ["#FFFFFF", "#000000"];
  for (const direction of directions) {
    for (let step = 0; step <= 20; step += 1) {
      const candidate = mixHex(color, direction, step / 20);
      if (backgrounds.every((background) => contrastRatio(candidate, background) >= ratio)) {
        return candidate;
      }
    }
  }
  return color;
}

function readableInkOn(color: string): string {
  return contrastRatio(color, "#FFFFFF") >= contrastRatio(color, "#121816") ? "#FFFFFF" : "#121816";
}

export function deriveCustomTokens(
  baseTokens: ThemeTokens,
  accentHex: string,
  mode: ThemeMode,
): ThemeTokens {
  const tokens = { ...baseTokens };
  const fill = ensureReadable(
    accentHex,
    [tokens.surface, tokens.bg],
    mode === "dark" ? 4.5 : 3,
    mode,
  );
  tokens.accent = fill;
  tokens.accentInk = readableInkOn(fill);
  tokens.accentHover = mixHex(
    fill,
    tokens.accentInk === "#FFFFFF" ? "#000000" : "#FFFFFF",
    0.12,
  );
  if (contrastRatio(tokens.accentHover, tokens.accentInk) < 4.5) {
    tokens.accentHover = fill;
  }
  tokens.accentSoft = mixHex(tokens.surface, fill, 0.15);
  tokens.accentText = ensureReadable(
    fill,
    [tokens.surface, tokens.bg, tokens.accentSoft],
    4.5,
    mode,
  );
  tokens.focus = tokens.accentText;
  return tokens;
}

export function customThemeToDefinition(
  definition: CustomThemeDefinition,
  accentOptions: readonly AccentOption[] = ACCENT_OPTIONS,
): ThemeDefinition | null {
  const base = BUILTIN_THEMES[definition.baseId];
  if (!base) return null;
  const accent = accentOptions.find((candidate) => candidate.id === definition.accentId);
  if (!accent) return null;
  return {
    id: definition.id,
    name: definition.name,
    tag: "Personnel",
    description: `D’après ${base.name} · accent ${accent.name}`,
    mode: base.mode,
    builtIn: false,
    baseId: definition.baseId,
    accentId: accent.id,
    accentName: accent.name,
    accentHex: accent.hex,
    tokens: deriveCustomTokens(base.tokens, accent.hex, base.mode),
    headerArt: base.headerArt,
    headerArtLabel: base.headerArtLabel,
  };
}

export function themesForPreferences(
  preferences: ThemePreferences,
  accentOptions: readonly AccentOption[] = ACCENT_OPTIONS,
): ThemeDefinition[] {
  return [
    ...BUILTIN_THEME_IDS.map((id) => BUILTIN_THEMES[id]),
    ...preferences.customThemes
      .map((definition) => customThemeToDefinition(definition, accentOptions))
      .filter((theme): theme is ThemeDefinition => theme !== null),
  ];
}

export function findTheme(
  preferences: ThemePreferences,
  themeId: string,
): ThemeDefinition | null {
  return themesForPreferences(preferences).find((theme) => theme.id === themeId) ?? null;
}

export function activeThemeForPreferences(preferences: ThemePreferences): ThemeDefinition {
  return (
    findTheme(preferences, preferences.activeThemeId) ??
    BUILTIN_THEMES[DEFAULT_THEME_ID]
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isBaseThemeId(value: unknown): value is BaseThemeId {
  return value === "clair" || value === "sombre";
}

function isAccentId(value: unknown): value is AccentId {
  return typeof value === "string" && ACCENT_BY_ID.has(value as AccentId);
}

export function sanitizeThemePreferences(value: unknown): ThemePreferences {
  if (!isRecord(value)) return DEFAULT_THEME_PREFERENCES;
  const activeThemeId =
    typeof value.activeThemeId === "string" && value.activeThemeId.trim() !== ""
      ? value.activeThemeId.trim()
      : DEFAULT_THEME_ID;
  if (!Array.isArray(value.customThemes)) {
    return { activeThemeId, customThemes: [] };
  }
  const seen = new Set<string>(BUILTIN_THEME_IDS);
  const customThemes: CustomThemeDefinition[] = [];
  for (const candidate of value.customThemes) {
    if (customThemes.length >= MAX_CUSTOM_THEMES) break;
    if (!isRecord(candidate)) continue;
    if (
      typeof candidate.id !== "string" ||
      candidate.id === "" ||
      typeof candidate.name !== "string" ||
      !isBaseThemeId(candidate.baseId) ||
      !isAccentId(candidate.accentId)
    ) {
      continue;
    }
    const id = candidate.id.trim();
    const name = candidate.name.trim().slice(0, MAX_THEME_NAME_LENGTH);
    if (id === "" || name === "" || seen.has(id)) continue;
    seen.add(id);
    customThemes.push({ id, name, baseId: candidate.baseId, accentId: candidate.accentId });
  }
  return { activeThemeId, customThemes };
}

export interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function themeStorageKey(userId: string): string {
  return `mediatech-theme-v1:${userId}`;
}

export function loadThemePreferences(
  storage: ThemeStorage,
  userId: string,
): ThemePreferences {
  try {
    const raw = storage.getItem(themeStorageKey(userId));
    if (!raw) return DEFAULT_THEME_PREFERENCES;
    const parsed: unknown = JSON.parse(raw);
    return sanitizeThemePreferences(parsed);
  } catch {
    return DEFAULT_THEME_PREFERENCES;
  }
}

export function saveThemePreferences(
  storage: ThemeStorage,
  userId: string,
  preferences: ThemePreferences,
): void {
  try {
    storage.setItem(themeStorageKey(userId), JSON.stringify(preferences));
  } catch {
    // Le stockage local peut être indisponible (navigation privée) : le thème reste actif en mémoire.
  }
}

const APP_VARIABLE_MAP = {
  bg: "--bg",
  bgDeep: "--bg-deep",
  surface: "--surface",
  surface2: "--surface-2",
  surface3: "--surface-3",
  ink: "--ink",
  ink2: "--ink-2",
  ink3: "--ink-3",
  line: "--line",
  lineStrong: "--line-strong",
  accent: "--accent",
  accentHover: "--accent-hover",
  accentInk: "--accent-ink",
  accentText: "--accent-text",
  accentSoft: "--accent-soft",
  brass: "--brass",
  brassInk: "--brass-ink",
  rail: "--rail",
  rail2: "--rail-2",
  railInk: "--rail-ink",
  railInk2: "--rail-ink-2",
  railLine: "--rail-line",
  railHover: "--rail-hover",
  railSelected: "--rail-selected",
  railAccent: "--rail-accent",
  focus: "--focus",
  danger: "--danger",
  dangerSoft: "--danger-soft",
  toreadFg: "--st-toread-fg",
  toreadBg: "--st-toread-bg",
  readingFg: "--st-reading-fg",
  readingBg: "--st-reading-bg",
  readFg: "--st-read-fg",
  readBg: "--st-read-bg",
  shadow: "--shadow",
  shadowSoft: "--shadow-soft",
  scrim: "--scrim",
} as const satisfies Record<keyof ThemeTokens, string>;

const LEGACY_VARIABLE_MAP = {
  "--paper": "bg",
  "--paper-2": "surface2",
  "--line-2": "lineStrong",
  "--line-control": "lineStrong",
  "--accent-light": "accentSoft",
  "--danger-light": "dangerSoft",
  "--rail-bg": "rail",
  "--rail-bg-2": "rail2",
  "--rail-ink-3": "railInk2",
  "--rail-focus": "railAccent",
  "--backdrop": "scrim",
} as const satisfies Record<string, keyof ThemeTokens>;

/**
 * Applique un thème sur la racine du document. Les variables historiques de
 * l'application sont conservées pour ne pas réécrire toute la feuille de style.
 */
export function applyTheme(
  theme: ThemeDefinition,
  root: HTMLElement = document.documentElement,
): void {
  for (const [token, variable] of Object.entries(APP_VARIABLE_MAP)) {
    root.style.setProperty(variable, theme.tokens[token as keyof ThemeTokens]);
  }
  for (const [variable, token] of Object.entries(LEGACY_VARIABLE_MAP)) {
    root.style.setProperty(variable, theme.tokens[token]);
  }
  root.style.setProperty("--accent-active", theme.tokens.accentHover);
  const dangerInk = readableInkOn(theme.tokens.danger);
  root.style.setProperty("--danger-ink", dangerInk);
  root.style.setProperty(
    "--danger-hover",
    mixHex(theme.tokens.danger, dangerInk === "#FFFFFF" ? "#000000" : "#FFFFFF", 0.12),
  );
  root.dataset.theme = theme.builtIn ? theme.id : "custom";
  root.style.colorScheme = theme.mode;
}

export function themeForUser(
  preferences: ThemePreferences,
  themeId: string,
): ThemeDefinition {
  return findTheme(preferences, themeId) ?? activeThemeForPreferences(preferences);
}
