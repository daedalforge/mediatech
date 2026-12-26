import { afterEach, describe, expect, it } from "vitest";
import {
  createLibraryForTest,
  createTestServer,
  registerAccount,
  type RegisteredAccount,
  type TestServer,
} from "../../test/server.js";
import type { Library } from "../../domain/types.js";
import type { LibrarySummary } from "../../shared/api.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

async function setup(): Promise<{ server: TestServer; account: RegisteredAccount; cookie: string }> {
  server = createTestServer();
  const account = await registerAccount(server);
  return { server, account, cookie: account.cookie };
}

describe("API /api/libraries", () => {
  it("liste, crée, lit, renomme et supprime ses bibliothèques", async () => {
    const { server, cookie } = await setup();
    const initial = await server.app.inject({ method: "GET", url: "/api/libraries", headers: { cookie } });
    expect(initial.statusCode).toBe(200);
    const initialLibraries = initial.json() as Library[];
    expect(initialLibraries).toHaveLength(1);
    expect(initialLibraries[0]).toMatchObject({ name: "Mon carnet", ownerId: "id-1" });

    const created = await server.app.inject({
      method: "POST",
      url: "/api/libraries",
      headers: { cookie },
      payload: { name: "  Mes   classiques " },
    });
    expect(created.statusCode).toBe(201);
    const library = created.json() as Library;
    expect(library).toMatchObject({
      ownerId: "id-1",
      name: "Mes classiques",
      createdAt: "2026-12-26T10:00:00.000Z",
    });

    const list = await server.app.inject({ method: "GET", url: "/api/libraries", headers: { cookie } });
    expect((list.json() as Library[]).map((item) => item.id)).toEqual([
      initialLibraries[0]?.id,
      library.id,
    ]);

    const detail = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}`,
      headers: { cookie },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toEqual(library);

    const renamed = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}`,
      headers: { cookie },
      payload: { name: "  Classiques " },
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json()).toMatchObject({ id: library.id, name: "Classiques" });

    const deleted = await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}`,
      headers: { cookie },
    });
    expect(deleted.statusCode).toBe(204);
    const missing = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}`,
      headers: { cookie },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: `Bibliothèque introuvable : ${library.id}.` });
  });

  it("refuse deux bibliothèques du même propriétaire avec le même nom", async () => {
    const { server, cookie } = await setup();
    const first = await createLibraryForTest(server, cookie, "Été");

    for (const name of ["été", "  ÉTÉ  ", "Mon   carnet", "MON CARNET"]) {
      const response = await server.app.inject({
        method: "POST",
        url: "/api/libraries",
        headers: { cookie },
        payload: { name },
      });
      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({ error: "Vous avez déjà une bibliothèque avec ce nom." });
    }

    const patch = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${first.id}`,
      headers: { cookie },
      payload: { name: "mon carnet" },
    });
    expect(patch.statusCode).toBe(409);
  });

  it("valide les noms, les corps et les identifiants", async () => {
    const { server, cookie } = await setup();
    const invalidPayloads: ReadonlyArray<Record<string, unknown>> = [
      {},
      { name: "   " },
      { name: "x".repeat(81) },
      { name: "Valide", autre: true },
    ];
    for (const payload of invalidPayloads) {
      const created = await server.app.inject({
        method: "POST",
        url: "/api/libraries",
        headers: { cookie },
        payload,
      });
      expect(created.statusCode).toBe(400);
      expect(created.json()).toMatchObject({ error: expect.any(String) });
    }

    const invalidId = await server.app.inject({
      method: "GET",
      url: "/api/libraries/%20%20",
      headers: { cookie },
    });
    expect(invalidId.statusCode).toBe(400);

    const missing = await server.app.inject({
      method: "GET",
      url: "/api/libraries/inconnue",
      headers: { cookie },
    });
    expect(missing.statusCode).toBe(404);

    const invalidPatch = await server.app.inject({
      method: "PATCH",
      url: "/api/libraries/inconnue",
      headers: { cookie },
      payload: { name: "" },
    });
    expect(invalidPatch.statusCode).toBe(404);
    const existing = await server.app.inject({ method: "GET", url: "/api/libraries", headers: { cookie } });
    const libraryId = (existing.json() as Library[])[0]?.id ?? "";
    const invalidBodyOnExisting = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${libraryId}`,
      headers: { cookie },
      payload: { nom: "Autre" },
    });
    expect(invalidBodyOnExisting.statusCode).toBe(400);
    const missingDelete = await server.app.inject({
      method: "DELETE",
      url: "/api/libraries/inconnue",
      headers: { cookie },
    });
    expect(missingDelete.statusCode).toBe(404);
  });

  it("isole les bibliothèques entre utilisateurs", async () => {
    const { server, cookie: albertCookie } = await setup();
    const albertLibrary = await createLibraryForTest(server, albertCookie, "Albert - Romans");
    const beatrice = await registerAccount(server, {
      displayName: "Béatrice",
      email: "beatrice@exemple.fr",
      password: "autre-mot-de-passe",
    });
    const beatriceLibraries = await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { cookie: beatrice.cookie },
    });
    expect(beatriceLibraries.json()).toMatchObject([
      { ownerId: beatrice.user.id, name: "Mon carnet" },
    ]);

    for (const method of ["GET", "PATCH", "DELETE"] as const) {
      const response = await server.app.inject({
        method,
        url: `/api/libraries/${albertLibrary.id}`,
        headers: { cookie: beatrice.cookie },
        ...(method === "PATCH" ? { payload: { name: "Volée" } } : {}),
      });
      expect(response.statusCode).toBe(404);
    }
    const albertList = await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { cookie: albertCookie },
    });
    expect((albertList.json() as Library[]).map((library) => library.name)).toEqual([
      "Mon carnet",
      "Albert - Romans",
    ]);
    const beatriceSameName = await server.app.inject({
      method: "POST",
      url: "/api/libraries",
      headers: { cookie: beatrice.cookie },
      payload: { name: "Albert - Romans" },
    });
    expect(beatriceSameName.statusCode).toBe(201);
  });

  it("supprime les livres d'une bibliothèque supprimée", async () => {
    const { server, cookie } = await setup();
    const library = await createLibraryForTest(server, cookie, "À supprimer");
    const created = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/books`,
      headers: { cookie },
      payload: { title: "Livre à supprimer" },
    });
    expect(created.statusCode).toBe(201);

    const deleted = await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}`,
      headers: { cookie },
    });
    expect(deleted.statusCode).toBe(204);
    const count = server.db.prepare("SELECT COUNT(*) AS count FROM books").get() as { count: number };
    expect(count.count).toBe(0);
  });

  it("désigne une bibliothèque par défaut parmi les bibliothèques accessibles", async () => {
    const { server, cookie } = await setup();
    const list = async (): Promise<LibrarySummary[]> =>
      (await server.app.inject({
        method: "GET",
        url: "/api/libraries",
        headers: { cookie },
      })).json() as LibrarySummary[];

    const initial = await list();
    expect(initial).toHaveLength(1);
    expect(initial[0]).toMatchObject({ name: "Mon carnet", isDefault: true });

    const romans = await createLibraryForTest(server, cookie, "Romans");
    expect(
      (await list()).map((library) => [library.name, library.isDefault]),
    ).toEqual([
      ["Mon carnet", true],
      ["Romans", false],
    ]);

    const set = await server.app.inject({
      method: "PUT",
      url: `/api/libraries/${romans.id}/default`,
      headers: { cookie },
    });
    expect(set.statusCode).toBe(204);
    expect(
      (await list()).map((library) => [library.name, library.isDefault]),
    ).toEqual([
      ["Mon carnet", false],
      ["Romans", true],
    ]);
    const detail = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${romans.id}`,
      headers: { cookie },
    });
    expect(detail.json()).toMatchObject({ id: romans.id, isDefault: true });

    const outsider = await registerAccount(server, {
      displayName: "Béatrice",
      email: "beatrice@exemple.fr",
      password: "autre-mot-de-passe",
    });
    const forbidden = await server.app.inject({
      method: "PUT",
      url: `/api/libraries/${romans.id}/default`,
      headers: { cookie: outsider.cookie },
    });
    expect(forbidden.statusCode).toBe(404);
    expect(forbidden.json()).toEqual({ error: `Bibliothèque introuvable : ${romans.id}.` });

    const invalid = await server.app.inject({
      method: "PUT",
      url: "/api/libraries/%20%20/default",
      headers: { cookie },
    });
    expect(invalid.statusCode).toBe(400);
    const missing = await server.app.inject({
      method: "PUT",
      url: "/api/libraries/inconnue/default",
      headers: { cookie },
    });
    expect(missing.statusCode).toBe(404);
  });

  it("retombe sur la première bibliothèque accessible quand la bibliothèque par défaut est supprimée", async () => {
    const { server, cookie } = await setup();
    const list = async (): Promise<LibrarySummary[]> =>
      (await server.app.inject({
        method: "GET",
        url: "/api/libraries",
        headers: { cookie },
      })).json() as LibrarySummary[];

    const initial = await list();
    const monCarnet = initial[0];
    if (!monCarnet) throw new Error("Bibliothèque par défaut attendue.");
    const romans = await createLibraryForTest(server, cookie, "Romans");
    expect((await server.app.inject({
      method: "PUT",
      url: `/api/libraries/${romans.id}/default`,
      headers: { cookie },
    })).statusCode).toBe(204);

    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${romans.id}`,
      headers: { cookie },
    })).statusCode).toBe(204);
    expect((await list()).map((library) => [library.name, library.isDefault])).toEqual([
      ["Mon carnet", true],
    ]);

    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${monCarnet.id}`,
      headers: { cookie },
    })).statusCode).toBe(204);
    expect(await list()).toEqual([]);

    const created = await createLibraryForTest(server, cookie, "Seule bibliothèque");
    expect(created).toMatchObject({ name: "Seule bibliothèque" });
    expect((await list()).map((library) => [library.name, library.isDefault])).toEqual([
      ["Seule bibliothèque", true],
    ]);
  });
});
