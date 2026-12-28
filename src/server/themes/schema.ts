import { z } from "zod";
import {
  THEME_ACCENT_IDS,
  THEME_BASE_IDS,
  THEME_BUILTIN_IDS,
} from "../../shared/api.js";

const BUILTIN_NAMES = new Set(["carnet", "clair", "sombre", "hiver"]);
const BUILTIN_IDS = new Set<string>(THEME_BUILTIN_IDS);
const MAX_CUSTOM_THEMES = 20;
const MAX_THEME_NAME_LENGTH = 32;
const MAX_THEME_ID_LENGTH = 80;

export const themePreferencesSchema = z
  .object({
    activeThemeId: z.string().trim().min(1),
    customThemes: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(MAX_THEME_ID_LENGTH),
          name: z.string().trim().min(1).max(MAX_THEME_NAME_LENGTH),
          baseId: z.enum(THEME_BASE_IDS),
          accentId: z.enum(THEME_ACCENT_IDS),
        }),
      )
      .max(MAX_CUSTOM_THEMES),
  })
  .superRefine((value, context) => {
    const customIds = new Set<string>();
    const names = new Set<string>();
    for (const theme of value.customThemes) {
      if (customIds.has(theme.id) || BUILTIN_IDS.has(theme.id)) {
        context.addIssue({
          code: "custom",
          path: ["customThemes"],
          message: "Identifiant de thème personnel invalide ou en double.",
        });
        return;
      }
      customIds.add(theme.id);
      const normalizedName = theme.name.toLocaleLowerCase();
      if (
        names.has(normalizedName) ||
        BUILTIN_NAMES.has(normalizedName)
      ) {
        context.addIssue({
          code: "custom",
          path: ["customThemes"],
          message: "Le nom d’un thème personnel doit être unique et différent des thèmes intégrés.",
        });
        return;
      }
      names.add(normalizedName);
    }
    if (
      !BUILTIN_IDS.has(value.activeThemeId) &&
      !customIds.has(value.activeThemeId)
    ) {
      context.addIssue({
        code: "custom",
        path: ["activeThemeId"],
        message: "Le thème actif doit exister dans les thèmes du compte.",
      });
    }
  });
