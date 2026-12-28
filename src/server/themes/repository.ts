import { DEFAULT_THEME_PREFERENCES, type ThemePreferencesPayload } from "../../shared/api.js";
import type { SqliteDatabase } from "../db/database.js";

export interface ThemesStore {
  get(userId: string): ThemePreferencesPayload;
  save(userId: string, preferences: ThemePreferencesPayload): void;
}

interface ThemePreferencesRow {
  readonly active_theme_id: string;
  readonly custom_themes: string;
}

/** Préférences visuelles d'un compte, persistées avec les autres données SQLite. */
export class SqliteThemesRepository implements ThemesStore {
  private readonly db: SqliteDatabase;
  private readonly now: () => Date;

  constructor(db: SqliteDatabase, now: () => Date) {
    this.db = db;
    this.now = now;
  }

  get(userId: string): ThemePreferencesPayload {
    const row = this.db
      .prepare("SELECT active_theme_id, custom_themes FROM user_theme_preferences WHERE user_id = ?")
      .get(userId) as ThemePreferencesRow | undefined;
    if (!row) return DEFAULT_THEME_PREFERENCES;
    try {
      const parsed: unknown = JSON.parse(row.custom_themes);
      return {
        activeThemeId: row.active_theme_id,
        customThemes: Array.isArray(parsed) ? parsed : [],
      };
    } catch {
      return DEFAULT_THEME_PREFERENCES;
    }
  }

  save(userId: string, preferences: ThemePreferencesPayload): void {
    this.db
      .prepare(
        `INSERT INTO user_theme_preferences (user_id, active_theme_id, custom_themes, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           active_theme_id = excluded.active_theme_id,
           custom_themes = excluded.custom_themes,
           updated_at = excluded.updated_at`,
      )
      .run(
        userId,
        preferences.activeThemeId,
        JSON.stringify(preferences.customThemes),
        this.now().toISOString(),
      );
  }
}
