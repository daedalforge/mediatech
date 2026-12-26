import { afterEach, describe, expect, it } from "vitest";
import type { Book } from "../../domain/types.js";
import type { LibraryMembersResponse, LibrarySummary } from "../../shared/api.js";
import { createTestServer, registerAccount, type TestServer } from "../../test/server.js";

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

async function invite(target: TestServer, cookie: string, libraryId: string, email: string) {
  const response = await target.app.inject({
    method: "POST",
    url: `/api/libraries/${libraryId}/invitations`,
    headers: { cookie },
    payload: { email },
  });
  expect(response.statusCode).toBe(201);
  return response.json() as { id: string; email: string; libraryId: string };
}

async function accept(target: TestServer, cookie: string, invitationId: string): Promise<void> {
  const response = await target.app.inject({
    method: "POST",
    url: `/api/invitations/${invitationId}/accept`,
    headers: { cookie },
  });
  expect(response.statusCode).toBe(204);
}

async function books(target: TestServer, cookie: string, libraryId: string): Promise<Book[]> {
  const response = await target.app.inject({
    method: "GET",
    url: `/api/libraries/${libraryId}/books`,
    headers: { cookie },
  });
  expect(response.statusCode).toBe(200);
  return response.json() as Book[];
}

describe("partage de bibliothèque", () => {
  it("invite un compte, accepte l'invitation et rend le livre visible avec un suivi personnel", async () => {
    const { server, owner, member, library } = await setup();
    const created = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/books`,
      headers: { cookie: owner.cookie },
      payload: { title: "Dune", status: "read", rating: 5, review: "Relu" },
    });
    expect(created.statusCode).toBe(201);
    const book = created.json() as Book;

    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    const pending = await server.app.inject({
      method: "GET",
      url: "/api/invitations",
      headers: { cookie: member.cookie },
    });
    expect(pending.statusCode).toBe(200);
    expect(pending.json()).toEqual([
      {
        id: invitation.id,
        libraryId: library.id,
        libraryName: "Mon carnet",
        ownerName: "Albert Camus",
        createdAt: "2026-12-26T10:00:00.000Z",
      },
    ]);

    await accept(server, member.cookie, invitation.id);

    const memberLibraries = (await server.app.inject({
      method: "GET",
      url: "/api/libraries",
      headers: { cookie: member.cookie },
    })).json() as LibrarySummary[];
    expect(memberLibraries).toHaveLength(2);
    expect(memberLibraries[1]).toMatchObject({
      id: library.id,
      name: "Mon carnet",
      role: "member",
      ownerName: "Albert Camus",
    });

    const seenByMember = await books(server, member.cookie, library.id);
    expect(seenByMember).toEqual([
      expect.objectContaining({ id: book.id, title: "Dune", status: "to-read", rating: null, review: null }),
    ]);

    const memberUpdate = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/books/${book.id}`,
      headers: { cookie: member.cookie },
      payload: { status: "reading", rating: 3, review: "Je commence" },
    });
    expect(memberUpdate.statusCode).toBe(200);
    expect(memberUpdate.json()).toMatchObject({
      status: "reading",
      rating: 3,
      review: "Je commence",
    });

    const seenByOwner = await books(server, owner.cookie, library.id);
    expect(seenByOwner).toEqual([
      expect.objectContaining({ id: book.id, title: "Dune", status: "read", rating: 5, review: "Relu" }),
    ]);

    const ownerMembers = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}/members`,
      headers: { cookie: owner.cookie },
    });
    expect(ownerMembers.json()).toEqual({
      members: [
        expect.objectContaining({ userId: owner.user.id, role: "owner" }),
        expect.objectContaining({ userId: member.user.id, role: "member" }),
      ],
      invitations: [],
    });
    expect(await server.app.inject({
      method: "GET",
      url: "/api/invitations",
      headers: { cookie: member.cookie },
    }).then((response) => response.json())).toEqual([]);
  });

  it("conserve le suivi de chaque membre quand un autre modifie les tags partagés", async () => {
    const { server, owner, member, library } = await setup();
    const created = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/books`,
      headers: { cookie: owner.cookie },
      payload: { title: "Dune", status: "read", rating: 5, review: "Relu" },
    });
    expect(created.statusCode).toBe(201);
    const book = created.json() as Book;
    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, invitation.id);

    const sharedTags = await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/books/${book.id}`,
      headers: { cookie: member.cookie },
      payload: { tags: ["BD", "science-fiction"] },
    });
    expect(sharedTags.statusCode).toBe(200);
    expect(sharedTags.json()).toMatchObject({
      tags: ["bd", "science-fiction"],
      status: "to-read",
      rating: null,
      review: null,
    });

    expect(await books(server, owner.cookie, library.id)).toEqual([
      expect.objectContaining({
        id: book.id,
        tags: ["bd", "science-fiction"],
        status: "read",
        rating: 5,
        review: "Relu",
      }),
    ]);
  });

  it("laisse un membre ajouter et retirer un livre, sans les droits de gestion", async () => {
    const { server, owner, member, library } = await setup();
    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, invitation.id);

    const created = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/books`,
      headers: { cookie: member.cookie },
      payload: { title: "Le Hobbit", status: "reading" },
    });
    expect(created.statusCode).toBe(201);
    const book = created.json() as Book;
    expect(await books(server, owner.cookie, library.id)).toEqual([
      expect.objectContaining({ id: book.id, title: "Le Hobbit", status: "to-read" }),
    ]);

    expect((await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: member.cookie },
      payload: { name: "Autre nom" },
    })).statusCode).toBe(403);
    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(403);
    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/books/${book.id}`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);

    const members = await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}/members`,
      headers: { cookie: member.cookie },
    });
    expect((members.json() as LibraryMembersResponse).invitations).toEqual([]);
  });

  it("gère l'invitation : validation, doublon, annulation et refus", async () => {
    const { server, owner, member, other, library } = await setup();

    const unknown = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/invitations`,
      headers: { cookie: owner.cookie },
      payload: { email: "inconnu@exemple.fr" },
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({ error: "Aucun compte n'utilise cette adresse e-mail." });

    const invalid = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/invitations`,
      headers: { cookie: owner.cookie },
      payload: { email: "pas-un-email" },
    });
    expect(invalid.statusCode).toBe(400);

    const self = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/invitations`,
      headers: { cookie: owner.cookie },
      payload: { email: owner.user.email },
    });
    expect(self.statusCode).toBe(409);
    expect(self.json()).toEqual({ error: "Cette personne fait déjà partie de la bibliothèque." });

    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    const duplicate = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/invitations`,
      headers: { cookie: owner.cookie },
      payload: { email: member.user.email },
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json()).toEqual({
      error: "Une invitation est déjà en attente pour cette adresse e-mail.",
    });

    const wrongAccepter = await server.app.inject({
      method: "POST",
      url: `/api/invitations/${invitation.id}/accept`,
      headers: { cookie: other.cookie },
    });
    expect(wrongAccepter.statusCode).toBe(404);
    expect((await server.app.inject({
      method: "GET",
      url: "/api/invitations",
      headers: { cookie: other.cookie },
    })).json()).toEqual([]);

    expect((await server.app.inject({
      method: "POST",
      url: `/api/invitations/${invitation.id}/decline`,
      headers: { cookie: other.cookie },
    })).statusCode).toBe(404);

    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/invitations/${invitation.id}`,
      headers: { cookie: owner.cookie },
    })).statusCode).toBe(204);
    expect((await server.app.inject({
      method: "POST",
      url: `/api/invitations/${invitation.id}/accept`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(404);

    const second = await invite(server, owner.cookie, library.id, member.user.email);
    expect((await server.app.inject({
      method: "POST",
      url: `/api/invitations/${second.id}/decline`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);
    expect((await server.app.inject({
      method: "POST",
      url: `/api/invitations/${second.id}/accept`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(404);
  });

  it("refuse les actions de gestion à un membre ou à un non-membre", async () => {
    const { server, owner, member, other, library } = await setup();
    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, invitation.id);

    expect((await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/invitations`,
      headers: { cookie: member.cookie },
      payload: { email: other.user.email },
    })).statusCode).toBe(403);
    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/members/${owner.user.id}`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(403);

    for (const request of [
      { method: "GET" as const, url: `/api/libraries/${library.id}` },
      { method: "GET" as const, url: `/api/libraries/${library.id}/members` },
      { method: "GET" as const, url: `/api/libraries/${library.id}/books` },
      { method: "POST" as const, url: `/api/libraries/${library.id}/invitations`, payload: { email: member.user.email } },
    ]) {
      const response = await server.app.inject({
        ...request,
        headers: { cookie: other.cookie },
      });
      expect(response.statusCode).toBe(404);
    }

    const missingLibrary = await server.app.inject({
      method: "GET",
      url: "/api/libraries/inconnue/members",
      headers: { cookie: owner.cookie },
    });
    expect(missingLibrary.statusCode).toBe(404);
  });

  it("retire un membre, supprime son suivi et refuse le départ du propriétaire", async () => {
    const { server, owner, member, library } = await setup();
    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, invitation.id);
    const created = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/books`,
      headers: { cookie: owner.cookie },
      payload: { title: "Dune" },
    });
    const book = created.json() as Book;
    await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}/books/${book.id}`,
      headers: { cookie: member.cookie },
      payload: { status: "read", rating: 5 },
    });
    const countReads = () => {
      const row = server.db
        .prepare("SELECT COUNT(*) AS count FROM book_reads WHERE user_id = ? AND book_id = ?")
        .get(member.user.id, book.id) as { count: number };
      return row.count;
    };
    expect(countReads()).toBe(1);

    const removed = await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/members/${member.user.id}`,
      headers: { cookie: owner.cookie },
    });
    expect(removed.statusCode).toBe(204);
    expect(countReads()).toBe(0);
    expect((await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}/books`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(404);

    const ownerSelfRemoval = await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/members/${owner.user.id}`,
      headers: { cookie: owner.cookie },
    });
    expect(ownerSelfRemoval.statusCode).toBe(400);
    expect(ownerSelfRemoval.json()).toEqual({
      error: "Le propriétaire ne peut pas être retiré de la bibliothèque.",
    });

    const unknownMember = await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/members/${member.user.id}`,
      headers: { cookie: owner.cookie },
    });
    expect(unknownMember.statusCode).toBe(404);

    const ownerLeave = await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/leave`,
      headers: { cookie: owner.cookie },
    });
    expect(ownerLeave.statusCode).toBe(403);
    expect(ownerLeave.json()).toEqual({
      error: "Le propriétaire ne peut pas quitter sa propre bibliothèque.",
    });

    const secondInvitation = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, secondInvitation.id);
    expect((await books(server, member.cookie, library.id))[0]).toMatchObject({ status: "to-read", rating: null });
    expect((await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/leave`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);
    expect((await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(404);
    expect((await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/leave`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(404);
  });

  it("renomme et supprime une bibliothèque partagée côté propriétaire, avec cascade", async () => {
    const { server, owner, member, library } = await setup();
    expect((await server.app.inject({
      method: "PATCH",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: owner.cookie },
      payload: { name: "Romans partagés" },
    })).statusCode).toBe(200);
    expect((await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: owner.cookie },
    })).json()).toMatchObject({ name: "Romans partagés", role: "owner", ownerName: "Albert Camus" });

    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, invitation.id);
    expect((await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: member.cookie },
    })).json()).toMatchObject({ name: "Romans partagés", role: "member", ownerName: "Albert Camus" });

    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: owner.cookie },
    })).statusCode).toBe(204);
    expect((await server.app.inject({
      method: "GET",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(404);
    const rows = server.db
      .prepare("SELECT COUNT(*) AS count FROM library_members WHERE library_id = ?")
      .get(library.id) as { count: number };
    expect(rows.count).toBe(0);
  });

  it("laisse un membre choisir une bibliothèque partagée par défaut et la réassigne si elle disparaît", async () => {
    const { server, owner, member, library } = await setup();
    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, invitation.id);
    const listFor = async (cookie: string): Promise<LibrarySummary[]> =>
      (await server.app.inject({
        method: "GET",
        url: "/api/libraries",
        headers: { cookie },
      })).json() as LibrarySummary[];
    const ownLibraryId = (await listFor(member.cookie)).find(
      (item) => item.role === "owner",
    )?.id;
    if (!ownLibraryId) throw new Error("Bibliothèque personnelle du membre attendue.");

    expect((await listFor(member.cookie)).map((item) => [item.id, item.isDefault])).toEqual([
      [ownLibraryId, true],
      [library.id, false],
    ]);

    expect((await server.app.inject({
      method: "PUT",
      url: `/api/libraries/${library.id}/default`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);
    expect((await listFor(member.cookie)).map((item) => [item.id, item.isDefault])).toEqual([
      [ownLibraryId, false],
      [library.id, true],
    ]);
    expect((await listFor(owner.cookie)).map((item) => [item.id, item.isDefault])).toEqual([
      [library.id, true],
    ]);

    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}/members/${member.user.id}`,
      headers: { cookie: owner.cookie },
    })).statusCode).toBe(204);
    expect((await listFor(member.cookie)).map((item) => [item.id, item.isDefault])).toEqual([
      [ownLibraryId, true],
    ]);

    const second = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, second.id);
    expect((await server.app.inject({
      method: "PUT",
      url: `/api/libraries/${library.id}/default`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);
    expect((await server.app.inject({
      method: "POST",
      url: `/api/libraries/${library.id}/leave`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);
    expect((await listFor(member.cookie)).map((item) => [item.id, item.isDefault])).toEqual([
      [ownLibraryId, true],
    ]);

    const third = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, third.id);
    expect((await server.app.inject({
      method: "PUT",
      url: `/api/libraries/${library.id}/default`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);
    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${library.id}`,
      headers: { cookie: owner.cookie },
    })).statusCode).toBe(204);
    expect((await listFor(member.cookie)).map((item) => [item.id, item.isDefault])).toEqual([
      [ownLibraryId, true],
    ]);
    expect(await listFor(owner.cookie)).toEqual([]);
  });

  it("donne la bibliothèque partagée acceptée comme défaut quand le compte n'en a plus", async () => {
    const { server, owner, member, library } = await setup();
    const listFor = async (cookie: string): Promise<LibrarySummary[]> =>
      (await server.app.inject({
        method: "GET",
        url: "/api/libraries",
        headers: { cookie },
      })).json() as LibrarySummary[];
    const ownLibrary = (await listFor(member.cookie)).find((item) => item.role === "owner");
    if (!ownLibrary) throw new Error("Bibliothèque personnelle du membre attendue.");
    expect((await server.app.inject({
      method: "DELETE",
      url: `/api/libraries/${ownLibrary.id}`,
      headers: { cookie: member.cookie },
    })).statusCode).toBe(204);
    expect(await listFor(member.cookie)).toEqual([]);

    const invitation = await invite(server, owner.cookie, library.id, member.user.email);
    await accept(server, member.cookie, invitation.id);
    expect((await listFor(member.cookie)).map((item) => [item.id, item.role, item.isDefault])).toEqual([
      [library.id, "member", true],
    ]);
  });
});
