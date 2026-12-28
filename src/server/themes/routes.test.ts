import { afterEach, describe, expect, it } from "vitest";
import {
  createTestServer,
  registerAccount,
  type RegisteredAccount,
  type TestServer,
} from "../../test/server.js";
import { DEFAULT_THEME_PREFERENCES } from "../../shared/api.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

const PREFERENCES = {
  activeThemeId: "custom-1",
  customThemes: [
    { id: "custom-1", name: "Veillée", baseId: "sombre", accentId: "baie" },
  ],
};

async function getPreferences(account: RegisteredAccount) {
  return server!.app.inject({
    method: "GET",
    url: "/api/preferences/theme",
    headers: { cookie: account.cookie },
  });
}

async function putPreferences(account: RegisteredAccount, payload: unknown) {
  return server!.app.inject({
    method: "PUT",
    url: "/api/preferences/theme",
    headers: { cookie: account.cookie },
    payload: payload as Record<string, unknown>,
  });
}

describe("API /api/preferences/theme", () => {
  it("renvoie les préférences par défaut, enregistre puis relit celles du compte", async () => {
    server = createTestServer();
    const account = await registerAccount(server);

    const initial = await getPreferences(account);
    expect(initial.statusCode).toBe(200);
    expect(initial.json()).toEqual(DEFAULT_THEME_PREFERENCES);

    const saved = await putPreferences(account, PREFERENCES);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual(PREFERENCES);
    const read = await getPreferences(account);
    expect(read.json()).toEqual(PREFERENCES);
  });

  it("nettoie les espaces autour des noms et identifiants", async () => {
    server = createTestServer();
    const account = await registerAccount(server);
    const trimmed = await putPreferences(account, {
      activeThemeId: " custom-1 ",
      customThemes: [
        { id: " custom-1 ", name: "  Veillée  ", baseId: "clair", accentId: "encre" },
      ],
    });
    expect(trimmed.statusCode).toBe(200);
    expect(trimmed.json()).toEqual({
      activeThemeId: "custom-1",
      customThemes: [
        { id: "custom-1", name: "Veillée", baseId: "clair", accentId: "encre" },
      ],
    });
  });

  it("isole les préférences de deux comptes", async () => {
    server = createTestServer();
    const first = await registerAccount(server);
    const second = await registerAccount(server, { email: "second@exemple.fr" });
    await putPreferences(first, PREFERENCES);
    expect((await getPreferences(second)).json()).toEqual(DEFAULT_THEME_PREFERENCES);
    expect((await getPreferences(first)).json()).toEqual(PREFERENCES);
  });

  it("refuse une route non authentifiée", async () => {
    server = createTestServer();
    const response = await server.app.inject({ method: "GET", url: "/api/preferences/theme" });
    expect(response.statusCode).toBe(401);
  });

  it("valide le thème actif, les bases, les accents et les doublons", async () => {
    server = createTestServer();
    const account = await registerAccount(server);
    const invalidPayloads: readonly unknown[] = [
      { activeThemeId: "absent", customThemes: [] },
      {
        activeThemeId: "custom-1",
        customThemes: [{ id: "custom-1", name: "A", baseId: "autre", accentId: "encre" }],
      },
      {
        activeThemeId: "custom-1",
        customThemes: [{ id: "custom-1", name: "A", baseId: "clair", accentId: "autre" }],
      },
      {
        activeThemeId: "custom-1",
        customThemes: [
          { id: "custom-1", name: "A", baseId: "clair", accentId: "encre" },
          { id: "custom-1", name: "B", baseId: "clair", accentId: "encre" },
        ],
      },
      {
        activeThemeId: "carnet",
        customThemes: [{ id: "carnet", name: "A", baseId: "clair", accentId: "encre" }],
      },
      {
        activeThemeId: "custom-1",
        customThemes: [
          { id: "custom-1", name: "Carnet", baseId: "clair", accentId: "encre" },
        ],
      },
      {
        activeThemeId: "custom-1",
        customThemes: [
          { id: "custom-1", name: "A", baseId: "clair", accentId: "encre" },
          { id: "custom-2", name: "a", baseId: "clair", accentId: "encre" },
        ],
      },
      { activeThemeId: "carnet", customThemes: [{ id: "", name: "A", baseId: "clair", accentId: "encre" }] },
      { activeThemeId: "carnet", customThemes: [{ id: "custom-1", name: "", baseId: "clair", accentId: "encre" }] },
      {
        activeThemeId: "carnet",
        customThemes: Array.from({ length: 21 }, (_, index) => ({
          id: `custom-${index}`,
          name: `Thème ${index}`,
          baseId: "clair",
          accentId: "encre",
        })),
      },
    ];
    for (const invalid of invalidPayloads) {
      const response = await putPreferences(account, invalid);
      expect(response.statusCode).toBe(400);
    }
    expect((await getPreferences(account)).json()).toEqual(DEFAULT_THEME_PREFERENCES);
  });
});
