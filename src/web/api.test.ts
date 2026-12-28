import { describe, expect, it } from "vitest";
import type { Book, LoanView, Location, User } from "../domain/types.js";
import type { InvitationForUser, LibraryInvitation, LibrarySummary } from "../shared/api.js";
import { createLibraryApi, LibraryApiError, type FetchLike } from "./api.js";

function responseJson(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const user: User = {
  id: "u1",
  displayName: "Albert Camus",
  email: "albert@exemple.fr",
  createdAt: "2026-12-26T10:00:00.000Z",
};

const library: LibrarySummary = {
  id: "l1",
  ownerId: "u1",
  name: "Mon carnet",
  createdAt: "2026-12-26T10:00:00.000Z",
  role: "owner",
  ownerName: "Albert Camus",
  isDefault: true,
};

const invitation: LibraryInvitation = {
  id: "inv-1",
  libraryId: "l1",
  email: "camille@exemple.fr",
  createdAt: "2026-12-26T10:10:00.000Z",
};

const location: Location = {
  id: "loc-1",
  libraryId: "l1",
  parentId: null,
  level: "building",
  name: "Maison",
  createdAt: "2026-12-26T10:20:00.000Z",
};

const incomingInvitation: InvitationForUser = {
  id: "inv-2",
  libraryId: "l1",
  libraryName: "Mon carnet",
  ownerName: "Albert Camus",
  createdAt: "2026-12-26T10:10:00.000Z",
};

const book: Book = {
  id: "b1",
  libraryId: "l1",
  title: "Dune",
  author: "Frank Herbert",
  isbn: null,
  status: "to-read",
  rating: null,
  review: null,
  description: null,
  tags: [],
  cover: null,
  locationId: null,
  addedOn: "2026-12-25",
  startedOn: null,
  finishedOn: null,
};

const loan: LoanView = {
  id: "loan-1",
  bookId: "b1",
  direction: "lent",
  counterparty: "Marie",
  loanedOn: "2026-12-25",
  dueOn: "2027-01-10",
  returnedOn: null,
  state: "active",
};

interface Call {
  path: string;
  method: string;
  body?: string | undefined;
}

function recordCalls(handle: (call: Call) => Response): { calls: Call[]; fetchMock: FetchLike } {
  const calls: Call[] = [];
  const fetchMock: FetchLike = async (input, init) => {
    const call: Call = {
      path: String(input),
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? init.body : undefined,
    };
    calls.push(call);
    return handle(call);
  };
  return { calls, fetchMock };
}

describe("createLibraryApi — session", () => {
  it("récupère l'utilisateur courant et retourne null sur un 401", async () => {
    const { calls, fetchMock } = recordCalls(() => responseJson({ user }));
    const api = createLibraryApi(fetchMock);
    expect(await api.getCurrentUser()).toEqual(user);
    expect(calls[0]).toMatchObject({ path: "/api/auth/me", method: "GET" });

    const anonymous = createLibraryApi(async () =>
      responseJson({ error: "Authentification requise." }, 401),
    );
    expect(await anonymous.getCurrentUser()).toBeNull();

    const failing = createLibraryApi(async () => responseJson({ error: "Panne." }, 500));
    await expect(failing.getCurrentUser()).rejects.toMatchObject({ status: 500, message: "Panne." });
  });

  it("inscrit, connecte et déconnecte", async () => {
    const { calls, fetchMock } = recordCalls((call) => {
      if (call.path === "/api/auth/logout") return new Response(null, { status: 204 });
      return responseJson({ user }, 201);
    });
    const api = createLibraryApi(fetchMock);
    expect(await api.register({ displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" })).toEqual(user);
    expect(await api.login({ email: "albert@exemple.fr", password: "mot-de-passe" })).toEqual(user);
    expect(await api.logout()).toBeUndefined();
    expect(calls[0]).toMatchObject({ path: "/api/auth/register", method: "POST" });
    expect(calls[0]?.body).toBe(
      JSON.stringify({ displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" }),
    );
    expect(calls[1]).toMatchObject({ path: "/api/auth/login", method: "POST" });
    expect(calls[1]?.body).toBe(JSON.stringify({ email: "albert@exemple.fr", password: "mot-de-passe" }));
    expect(calls[2]).toMatchObject({ path: "/api/auth/logout", method: "POST" });
  });
});

describe("createLibraryApi — thème", () => {
  it("lit et enregistre les préférences de thème du compte", async () => {
    const preferences = {
      activeThemeId: "hiver",
      customThemes: [
        { id: "custom-1", name: "Veillée", baseId: "sombre" as const, accentId: "baie" as const },
      ],
    };
    const { calls, fetchMock } = recordCalls(() => responseJson(preferences));
    const api = createLibraryApi(fetchMock);
    expect(await api.getThemePreferences()).toEqual(preferences);
    expect(await api.updateThemePreferences(preferences)).toEqual(preferences);
    expect(calls[0]).toMatchObject({ path: "/api/preferences/theme", method: "GET" });
    expect(calls[1]).toMatchObject({ path: "/api/preferences/theme", method: "PUT" });
    expect(calls[1]?.body).toBe(JSON.stringify(preferences));
  });
});

describe("createLibraryApi — bibliothèques", () => {
  it("liste, crée, renomme et supprime des bibliothèques", async () => {
    const { calls, fetchMock } = recordCalls((call) => {
      if (call.method === "DELETE" || call.method === "PUT") {
        return new Response(null, { status: 204 });
      }
      if (call.method === "GET") return responseJson([library]);
      return responseJson(library, call.method === "POST" ? 201 : 200);
    });
    const api = createLibraryApi(fetchMock);
    expect(await api.listLibraries()).toEqual([library]);
    expect(await api.createLibrary({ name: "Romans" })).toEqual(library);
    expect(await api.updateLibrary("l1", { name: "Classiques" })).toEqual(library);
    await api.deleteLibrary("l1");
    await api.setDefaultLibrary("l1");
    expect(calls[0]).toMatchObject({ path: "/api/libraries", method: "GET" });
    expect(calls[1]).toMatchObject({ path: "/api/libraries", method: "POST" });
    expect(calls[1]?.body).toBe(JSON.stringify({ name: "Romans" }));
    expect(calls[2]).toMatchObject({ path: "/api/libraries/l1", method: "PATCH" });
    expect(calls[2]?.body).toBe(JSON.stringify({ name: "Classiques" }));
    expect(calls[3]).toMatchObject({ path: "/api/libraries/l1", method: "DELETE" });
    expect(calls[4]).toMatchObject({ path: "/api/libraries/l1/default", method: "PUT" });
  });
});

describe("createLibraryApi — partage", () => {
  it("gère les membres, les invitations et le départ d'une bibliothèque", async () => {
    const { calls, fetchMock } = recordCalls((call) => {
      if (call.path.endsWith("/members") && call.method === "GET") {
        return responseJson({ members: [], invitations: [] });
      }
      if (call.path === "/api/invitations" && call.method === "GET") {
        return responseJson([incomingInvitation]);
      }
      if (call.path.endsWith("/invitations") && call.method === "POST") {
        return responseJson(invitation, 201);
      }
      if (call.method === "DELETE" || call.path.endsWith("/accept") || call.path.endsWith("/decline") || call.path.endsWith("/leave")) {
        return new Response(null, { status: 204 });
      }
      return responseJson({ error: "Requête inattendue." }, 404);
    });
    const api = createLibraryApi(fetchMock);
    expect(await api.listLibraryMembers("l1")).toEqual({ members: [], invitations: [] });
    expect(await api.inviteMember("l1", { email: "camille@exemple.fr" })).toEqual(invitation);
    await api.cancelInvitation("l1", "inv-1");
    await api.removeMember("l1", "u2");
    await api.leaveLibrary("l1");
    expect(await api.listInvitations()).toEqual([incomingInvitation]);
    await api.acceptInvitation("inv-2");
    await api.declineInvitation("inv-2");

    expect(calls[0]).toMatchObject({ path: "/api/libraries/l1/members", method: "GET" });
    expect(calls[1]).toMatchObject({ path: "/api/libraries/l1/invitations", method: "POST" });
    expect(calls[1]?.body).toBe(JSON.stringify({ email: "camille@exemple.fr" }));
    expect(calls[2]).toMatchObject({ path: "/api/libraries/l1/invitations/inv-1", method: "DELETE" });
    expect(calls[3]).toMatchObject({ path: "/api/libraries/l1/members/u2", method: "DELETE" });
    expect(calls[4]).toMatchObject({ path: "/api/libraries/l1/leave", method: "POST" });
    expect(calls[5]).toMatchObject({ path: "/api/invitations", method: "GET" });
    expect(calls[6]).toMatchObject({ path: "/api/invitations/inv-2/accept", method: "POST" });
    expect(calls[7]).toMatchObject({ path: "/api/invitations/inv-2/decline", method: "POST" });
  });
});

describe("createLibraryApi — couvertures", () => {
  it("résout une couverture par ISBN", async () => {
    const calls: Call[] = [];
    const fetchMock: FetchLike = async (input, init) => {
      calls.push({ path: String(input), method: init?.method ?? "GET" });
      return responseJson({ cover: "/api/covers/isbn/9782070368228" });
    };
    const api = createLibraryApi(fetchMock);
    expect(await api.retrieveCover("978-2-07-036822-8")).toEqual({
      cover: "/api/covers/isbn/9782070368228",
    });
    expect(calls[0]).toMatchObject({
      path: "/api/covers/isbn/978-2-07-036822-8/resolve",
      method: "POST",
    });
  });

  it("récupère la provenance d’une couverture et retourne null si elle est absente", async () => {
    const calls: Call[] = [];
    const fetchMock: FetchLike = async (input, init) => {
      const path = String(input);
      calls.push({ path, method: init?.method ?? "GET" });
      if (path.endsWith("/meta")) {
        return responseJson({ source: "bnf", fetchedAt: "2026-12-26T10:00:00.000Z" });
      }
      return responseJson({ error: "Aucune couverture trouvée pour cet ISBN." }, 404);
    };
    const api = createLibraryApi(fetchMock);
    expect(await api.getCoverMetadata("9782505123347")).toEqual({
      source: "bnf",
      fetchedAt: "2026-12-26T10:00:00.000Z",
    });
    expect(calls[0]).toMatchObject({
      path: "/api/covers/isbn/9782505123347/meta",
      method: "GET",
    });

    const missing = createLibraryApi(async () =>
      responseJson({ error: "Aucune couverture trouvée pour cet ISBN." }, 404),
    );
    expect(await missing.getCoverMetadata("9782505123347")).toBeNull();
  });

  it("téléverse une image de couverture pour une bibliothèque", async () => {
    const requests: Array<{ path: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = async (input, init) => {
      requests.push({ path: String(input), init });
      return responseJson({ cover: "/api/covers/uploads/upload-1" }, 201);
    };
    const image = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
    const api = createLibraryApi(fetchMock);
    expect(await api.uploadCover("l1", image)).toEqual({
      cover: "/api/covers/uploads/upload-1",
    });
    expect(requests[0]?.path).toBe("/api/libraries/l1/covers");
    expect(requests[0]?.init).toMatchObject({
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: image,
    });
  });
});

describe("createLibraryApi — emplacements", () => {
  it("liste, crée, renomme et supprime des emplacements", async () => {
    const { calls, fetchMock } = recordCalls((call) => {
      if (call.method === "DELETE") return new Response(null, { status: 204 });
      if (call.method === "GET") return responseJson([location]);
      return responseJson(location, call.method === "POST" ? 201 : 200);
    });
    const api = createLibraryApi(fetchMock);
    expect(await api.listLocations("l1")).toEqual([location]);
    expect(await api.createLocation("l1", { name: "Maison" })).toEqual(location);
    expect(await api.updateLocation("l1", "loc-1", { name: "Salon" })).toEqual(location);
    await api.deleteLocation("l1", "loc-1");

    expect(calls[0]).toMatchObject({ path: "/api/libraries/l1/locations", method: "GET" });
    expect(calls[1]).toMatchObject({ path: "/api/libraries/l1/locations", method: "POST" });
    expect(calls[1]?.body).toBe(JSON.stringify({ name: "Maison" }));
    expect(calls[2]).toMatchObject({ path: "/api/libraries/l1/locations/loc-1", method: "PATCH" });
    expect(calls[2]?.body).toBe(JSON.stringify({ name: "Salon" }));
    expect(calls[3]).toMatchObject({ path: "/api/libraries/l1/locations/loc-1", method: "DELETE" });
  });
});

describe("createLibraryApi — livres", () => {
  it("liste, crée, modifie et supprime un livre dans sa bibliothèque", async () => {
    const { calls, fetchMock } = recordCalls((call) => {
      if (call.method === "DELETE") return new Response(null, { status: 204 });
      if (call.method === "GET") return responseJson([book]);
      return responseJson(book, call.method === "POST" ? 201 : 200);
    });
    const api = createLibraryApi(fetchMock);
    expect(await api.listBooks("l1")).toEqual([book]);
    expect(await api.createBook("l1", { title: "Dune" })).toEqual(book);
    expect(await api.updateBook("l1", "b1", { rating: 5 })).toEqual(book);
    await api.deleteBook("l1", "b1");

    expect(calls[0]).toMatchObject({ path: "/api/libraries/l1/books", method: "GET" });
    expect(calls[1]).toMatchObject({ path: "/api/libraries/l1/books", method: "POST" });
    expect(calls[1]?.body).toBe(JSON.stringify({ title: "Dune" }));
    expect(calls[2]).toMatchObject({ path: "/api/libraries/l1/books/b1", method: "PATCH" });
    expect(calls[2]?.body).toBe(JSON.stringify({ rating: 5 }));
    expect(calls[3]).toMatchObject({ path: "/api/libraries/l1/books/b1", method: "DELETE" });
  });

  it("encode les identifiants et la recherche de métadonnées", async () => {
    const calls: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      calls.push(String(input));
      return responseJson([]);
    };
    const api = createLibraryApi(fetchMock);
    await api.listBooks("l 1/2");
    await api.deleteLibrary("l 1");
    await api.searchMetadata("La Peste & Camus");
    expect(calls).toEqual([
      "/api/libraries/l%201%2F2/books",
      "/api/libraries/l%201",
      "/api/metadata/search?q=La+Peste+%26+Camus",
    ]);
  });
});

describe("createLibraryApi — prêts", () => {
  it("liste, crée, modifie, clôt et supprime des prêts", async () => {
    const { calls, fetchMock } = recordCalls((call) => {
      if (call.method === "DELETE") return new Response(null, { status: 204 });
      if (call.method === "GET") return responseJson({ today: "2026-12-25", loans: [loan] });
      return responseJson(loan, call.method === "POST" && !call.path.endsWith("/return") ? 201 : 200);
    });
    const api = createLibraryApi(fetchMock);
    expect(await api.listLoans("l1")).toEqual({ today: "2026-12-25", loans: [loan] });
    expect(
      await api.createLoan("l1", "b1", {
        direction: "lent",
        counterparty: "Marie",
        dueOn: "2027-01-10",
      }),
    ).toEqual(loan);
    expect(await api.updateLoan("l1", "b1", "loan-1", { dueOn: null })).toEqual(loan);
    expect(await api.returnLoan("l1", "b1", "loan-1")).toEqual(loan);
    await api.deleteLoan("l1", "b1", "loan-1");

    expect(calls[0]).toMatchObject({ path: "/api/libraries/l1/loans", method: "GET" });
    expect(calls[1]).toMatchObject({ path: "/api/libraries/l1/books/b1/loans", method: "POST" });
    expect(calls[1]?.body).toBe(
      JSON.stringify({ direction: "lent", counterparty: "Marie", dueOn: "2027-01-10" }),
    );
    expect(calls[2]).toMatchObject({
      path: "/api/libraries/l1/books/b1/loans/loan-1",
      method: "PATCH",
    });
    expect(calls[2]?.body).toBe(JSON.stringify({ dueOn: null }));
    expect(calls[3]).toMatchObject({
      path: "/api/libraries/l1/books/b1/loans/loan-1/return",
      method: "POST",
    });
    expect(calls[4]).toMatchObject({
      path: "/api/libraries/l1/books/b1/loans/loan-1",
      method: "DELETE",
    });
  });
});

describe("createLibraryApi — assistant", () => {
  it("envoie la question et renvoie les livres cités", async () => {
    const answer = {
      answer: "Le Dahlia noir est votre seul polar.",
      books: [
        {
          id: "b1",
          libraryId: "l1",
          libraryName: "Mon carnet",
          title: "Le Dahlia noir",
          author: "James Ellroy",
          status: "to-read" as const,
          rating: null,
          locationLabel: "Chambre › Étagère basse",
          loan: null,
          reason: "polar",
        },
      ],
      externalBooks: [],
      generatedBy: "local" as const,
      scope: { libraryCount: 2, bookCount: 5 },
    };
    const { calls, fetchMock } = recordCalls(() => responseJson(answer));
    const api = createLibraryApi(fetchMock);
    expect(await api.askAssistant("Un polar")).toEqual(answer);
    expect(calls[0]).toMatchObject({ path: "/api/assistant", method: "POST" });
    expect(calls[0]?.body).toBe(JSON.stringify({ question: "Un polar" }));
  });

  it("lit la disponibilité de la transcription et envoie un audio brut", async () => {
    const calls: Array<{
      readonly path: string;
      readonly method: string;
      readonly headers: Headers;
      readonly body: unknown;
    }> = [];
    const fetchMock: FetchLike = async (input, init) => {
      calls.push({
        path: String(input),
        method: init?.method ?? "GET",
        headers: new Headers(init?.headers),
        body: init?.body,
      });
      return calls.length === 1
        ? responseJson({ available: true })
        : responseJson({ text: "Un polar" });
    };
    const api = createLibraryApi(fetchMock);

    await expect(api.getAssistantTranscription()).resolves.toEqual({ available: true });
    const audio = new Blob([new Uint8Array([1, 2, 3])], { type: "audio/mp4" });
    await expect(api.transcribeAssistantAudio(audio, "audio/mp4")).resolves.toEqual({
      text: "Un polar",
    });

    expect(calls[0]).toMatchObject({
      path: "/api/assistant/transcription",
      method: "GET",
    });
    expect(calls[1]?.path).toBe("/api/assistant/transcription");
    expect(calls[1]?.method).toBe("POST");
    expect(calls[1]?.headers.get("content-type")).toBe("audio/mp4");
    expect(calls[1]?.body).toBe(audio);
  });

  it("lit la disponibilité de la vision et envoie une photo brute", async () => {
    const calls: Array<{
      readonly path: string;
      readonly method: string;
      readonly headers: Headers;
      readonly body: unknown;
    }> = [];
    const fetchMock: FetchLike = async (input, init) => {
      calls.push({
        path: String(input),
        method: init?.method ?? "GET",
        headers: new Headers(init?.headers),
        body: init?.body,
      });
      return calls.length === 1
        ? responseJson({ available: true })
        : responseJson({ text: "Un résumé." });
    };
    const api = createLibraryApi(fetchMock);

    await expect(api.getAssistantVision()).resolves.toEqual({ available: true });
    const photo = new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" });
    await expect(api.readDescriptionPhoto(photo, "image/jpeg")).resolves.toEqual({
      text: "Un résumé.",
    });

    expect(calls[0]).toMatchObject({
      path: "/api/assistant/vision",
      method: "GET",
    });
    expect(calls[1]?.path).toBe("/api/assistant/vision");
    expect(calls[1]?.method).toBe("POST");
    expect(calls[1]?.headers.get("content-type")).toBe("image/jpeg");
    expect(calls[1]?.body).toBe(photo);
  });
});

describe("createLibraryApi — erreurs", () => {
  it("remonte le message d'erreur du serveur et son statut", async () => {
    const fetchMock: FetchLike = async () =>
      responseJson({ error: "Le titre est obligatoire." }, 400);
    const api = createLibraryApi(fetchMock);
    await expect(api.createBook("l1", { title: "" })).rejects.toMatchObject({
      name: "LibraryApiError",
      message: "Le titre est obligatoire.",
      status: 400,
    });
  });

  it("gère les erreurs réseau, les réponses illisibles et les réponses sans contenu", async () => {
    const offline = createLibraryApi(async () => {
      throw new TypeError("offline");
    });
    await expect(offline.listLibraries()).rejects.toBeInstanceOf(LibraryApiError);
    await expect(offline.getCurrentUser()).rejects.toMatchObject({ status: 0 });

    const invalid = createLibraryApi(async () => new Response("pas du json", { status: 200 }));
    await expect(invalid.listLibraries()).rejects.toThrow(/illisible/);

    const serverError = createLibraryApi(async () => new Response("boom", { status: 500 }));
    await expect(serverError.listLibraries()).rejects.toThrow(/serveur/);

    const emptyError = createLibraryApi(async () => responseJson({ error: "  " }, 409));
    await expect(emptyError.listLibraries()).rejects.toThrow(/échoué/);

    const noContent = createLibraryApi(async () => new Response(null, { status: 204 }));
    await expect(noContent.logout()).resolves.toBeUndefined();
    await expect(noContent.deleteLibrary("l1")).resolves.toBeUndefined();
  });
});
