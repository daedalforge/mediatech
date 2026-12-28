import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { SqliteThemesRepository } from "./repository.js";

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function setup(): { readonly database: SqliteDatabase; readonly themes: SqliteThemesRepository } {
  db = openDatabase(":memory:");
  const database = db;
  migrate(database);
  database
    .prepare(
      "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('u1', 'a@exemple.fr', 'Albert', 'hash', '2026-12-26T10:00:00.000Z')",
    )
    .run();
  return { database, themes: new SqliteThemesRepository(database, () => new Date("2026-12-26T10:00:00.000Z")) };
}

describe("SqliteThemesRepository", () => {
  it("renvoie les préférences par défaut puis enregistre et relit celles du compte", () => {
    const { database, themes } = setup();
    expect(themes.get("u1")).toEqual({ activeThemeId: "carnet", customThemes: [] });

    const preferences = {
      activeThemeId: "custom-1",
      customThemes: [
        {
          id: "custom-1",
          name: "Veillée",
          baseId: "sombre" as const,
          accentId: "baie" as const,
        },
      ],
    };
    themes.save("u1", preferences);
    expect(themes.get("u1")).toEqual(preferences);
    const row = database
      .prepare("SELECT custom_themes, updated_at FROM user_theme_preferences WHERE user_id = 'u1'")
      .get() as { custom_themes: string; updated_at: string };
    expect(JSON.parse(row.custom_themes)).toEqual(preferences.customThemes);
    expect(row.updated_at).toBe("2026-12-26T10:00:00.000Z");

    themes.save("u1", { activeThemeId: "hiver", customThemes: [] });
    expect(themes.get("u1")).toEqual({ activeThemeId: "hiver", customThemes: [] });
  });

  it("se replie sur les préférences par défaut si la colonne JSON est illisible", () => {
    const { database, themes } = setup();
    database
      .prepare(
        "INSERT INTO user_theme_preferences (user_id, active_theme_id, custom_themes, updated_at) VALUES ('u1', 'hiver', '{illisible', '2026-12-26T10:00:00.000Z')",
      )
      .run();
    expect(themes.get("u1")).toEqual({ activeThemeId: "carnet", customThemes: [] });
  });
});
