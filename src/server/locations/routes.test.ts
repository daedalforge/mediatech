import { afterEach, describe, expect, it } from "vitest";
import type { Book, Location } from "../../domain/types.js";
import type { LibrarySummary } from "../../shared/api.js";
import {
  createLibraryForTest,
  createTestServer,
  registerAccount,
  type TestServer,
} from "../../test/server.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

async function setup() {
  server = createTestServer();
  const owner = await registerAccount(server, {
    displayName: "Albert Camus",
    email: "albert@exemple.fr",
  });
  const member = await registerAccount(server, {
    displayName: "Camille Claudel",
    email: "camille@exemple.fr",
  });
  const other = await registerAccount(server, {
    displayName: "Daniel Pennac",
    email: "daniel@exemple.fr",
  });
  const libraries = (await server.app.inject({
    method: "GET",
    url: "/api/libraries",
    headers: { cookie: owner.cookie },
  })).json() as LibrarySummary[];
  const library = libraries[0];
  if (!library) throw new Error("Bibliothèque par défaut attendue.");
  return { server, owner, member, other, library };
}

async function createLocation(cookie: string, libraryId: string, name: string, parentId: string | null = null) {
  const response = await (server as TestServer).app.inject({
    method: "POST",
    url: `/api/libraries/${libraryId}/locations`,
    headers: { cookie },
    payload: { name, ...(parentId === null ? {} : { parentId }) },
  });
  expect(response.statusCode).toBe(201);
  return response.json() as Location;
}

async function createBook(cookie: string, libraryId: string, title: string, locationId: string | null) {
  const response = await (server as TestServer).app.inject({
    method: "POST",
    url: `/api/libraries/${libraryId}/books`,
    headers: { cookie },
    payload: { title, ...(locationId === null ? {} : { locationId }) },
  });
  expect(response.statusCode).toBe(201);
  return response.json() as Book;
}

describe("API /api/libraries/:libraryId/locations", () => {
  it("crée, liste et renomme une arborescence Bâtiment › Salle › Étagère", async () => {
    const { server, owner, library } = await setup();
    const building = await createLocation(owner.cookie, library.id, "  Maison ");
    expect(building).toMatchObject({ name: "Maison", level: "building", parentId: null });
    const room = await createLocation(owner.cookie, library.id, "Étagère A", building.id);
    expect(room).toMatchObject({ name: "Étagère A", level: "room", parentId: building.id });
    const shelf = await createLocation(owner.cookie, library.id, "Étagère du haut", room.id);
    expect(shelf).toMatchObject({ name: "Étagère du haut", level: "shelf", parentId: room.id });

    const list = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: owner.cookie },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([building, room, shelf]);

    const renamed = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/locations/${room.id}`,
      headers: { cookie: owner.cookie },
      payload: { name: "  Salon  " },
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json()).toMatchObject({ id: room.id, name: "Salon" });
  });

  it("valide le nom, le parent et l’unicité entre frères", async () => {
    const { server, owner, library } = await setup();
    const building = await createLocation(owner.cookie, library.id, "Maison");
    const room = await createLocation(owner.cookie, library.id, "Salon", building.id);
    const otherRoom = await createLocation(owner.cookie, library.id, "Bureau", building.id);
    const shelf = await createLocation(owner.cookie, library.id, "Étagère A", room.id);

    const duplicateRoot = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: owner.cookie },
      payload: { name: "MAISON" },
    });
    expect(duplicateRoot.statusCode).toBe(409);
    expect(duplicateRoot.json()).toEqual({ error: "Un emplacement porte déjà ce nom ici." });

    const duplicateSibling = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: owner.cookie },
      payload: { name: "salon", parentId: building.id },
    });
    expect(duplicateSibling.statusCode).toBe(409);

    const underShelf = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: owner.cookie },
      payload: { name: "Impossible", parentId: shelf.id },
    });
    expect(underShelf.statusCode).toBe(400);
    expect(underShelf.json()).toEqual({
      error: "Une étagère ne peut pas contenir de sous-emplacement.",
    });

    const missingParent = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: owner.cookie },
      payload: { name: "Orphelin", parentId: "inconnu" },
    });
    expect(missingParent.statusCode).toBe(404);

    const invalid = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: owner.cookie },
      payload: { name: "   " },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toMatchObject({ error: expect.any(String) });

    const renameDuplicate = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/locations/${room.id}`,
      headers: { cookie: owner.cookie },
      payload: { name: "BUREAU" },
    });
    expect(renameDuplicate.statusCode).toBe(409);
    expect((await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/locations/${otherRoom.id}`,
      headers: { cookie: owner.cookie },
      payload: { name: "Bureau" },
    })).statusCode).toBe(200);

    const renameSelf = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/locations/${room.id}`,
      headers: { cookie: owner.cookie },
      payload: { name: "Salon" },
    });
    expect(renameSelf.statusCode).toBe(200);
  });

  it("réserve l’accès aux membres de la bibliothèque, et laisse chaque membre gérer les lieux", async () => {
    const { server, owner, member, other, library } = await setup();
    const invitation = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/invitations`,
      headers: { cookie: owner.cookie },
      payload: { email: member.user.email },
    });
    const invitationId = (invitation.json() as { id: string }).id;
    expect((await server.app.inject({
      method: "POST",
      url: `/api/invitations/${invitationId}/accept`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);

    const created = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: member.cookie },
      payload: { name: "Bureau" },
    });
    expect(created.statusCode).toBe(201);
    const otherList = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: other.cookie },
    });
    expect(otherList.statusCode).toBe(404);
    const otherRename = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/locations/${(created.json() as Location).id}`,
      headers: { cookie: other.cookie },
      payload: { name: "Autre" },
    });
    expect(otherRename.statusCode).toBe(404);
  });

  it("isole les emplacements entre bibliothèques et refuse leur usage dans un livre d’une autre bibliothèque", async () => {
    const { server, owner, library } = await setup();
    const otherLibrary = await createLibraryForTest(server, owner.cookie, "BD");
    const firstLocation = await createLocation(owner.cookie, library.id, "Maison");
    await createLocation(owner.cookie, otherLibrary.id, "Bureau pro");

    const otherList = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${otherLibrary.id}/locations`,
      headers: { cookie: owner.cookie },
    });
    expect((otherList.json() as Location[]).map((location) => location.name)).toEqual(["Bureau pro"]);

    const foreignBook = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/books`,
      headers: { cookie: owner.cookie },
      payload: { title: "Dune", locationId: (otherList.json() as Location[])[0]?.id },
    });
    expect(foreignBook.statusCode).toBe(400);
    expect(foreignBook.json()).toEqual({ error: "Emplacement introuvable dans cette bibliothèque." });

    const bookInOwnLibrary = await createBook(owner.cookie, library.id, "Dune", firstLocation.id);
    expect(bookInOwnLibrary.locationId).toBe(firstLocation.id);
    const move = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/books/${bookInOwnLibrary.id}`,
      headers: { cookie: owner.cookie },
      payload: { locationId: null },
    });
    expect(move.statusCode).toBe(200);
    expect(move.json()).toMatchObject({ locationId: null });
  });

  it("supprime un sous-arbre et laisse les livres non rangés", async () => {
    const { server, owner, library } = await setup();
    const building = await createLocation(owner.cookie, library.id, "Maison");
    const room = await createLocation(owner.cookie, library.id, "Salon", building.id);
    const shelf = await createLocation(owner.cookie, library.id, "Étagère A", room.id);
    const atShelf = await createBook(owner.cookie, library.id, "Dune", shelf.id);
    const atRoom = await createBook(owner.cookie, library.id, "La Peste", room.id);
    const atBuilding = await createBook(owner.cookie, library.id, "Le Hobbit", building.id);
    const unlocated = await createBook(owner.cookie, library.id, "1984", null);

    const deleted = await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/locations/${building.id}`,
      headers: { cookie: owner.cookie },
    });
    expect(deleted.statusCode).toBe(204);
    const list = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}/locations`,
      headers: { cookie: owner.cookie },
    });
    expect(list.json()).toEqual([]);
    const books = (await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}/books`,
      headers: { cookie: owner.cookie },
    })).json() as Book[];
    expect(books.map((book) => book.id).sort()).toEqual(
      [atShelf.id, atRoom.id, atBuilding.id, unlocated.id].sort(),
    );
    expect(books.every((book) => book.locationId === null)).toBe(true);

    const missing = await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/locations/${building.id}`,
      headers: { cookie: owner.cookie },
    });
    expect(missing.statusCode).toBe(404);
  });
});
