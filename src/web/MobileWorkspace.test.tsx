// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Book, Location, User } from "../domain/types.js";
import type { InvitationForUser, LibrarySummary } from "../shared/api.js";
import { App } from "./App.js";
import type { LibraryApi } from "./api.js";
import { LIST_PREFERENCES_KEY, MOBILE_VIEW_KEY } from "./list-query.js";
import { MOBILE_MEDIA_QUERY } from "./use-media-query.js";

const TODAY = "2026-12-26";
const USER: User = {
  id: "u1",
  displayName: "Alex",
  email: "alex-mobile@exemple.test",
  createdAt: TODAY,
};
const INVITATION: InvitationForUser = {
  id: "inv-1",
  libraryId: "l3",
  libraryName: "Les classiques de Camille",
  ownerName: "Camille",
  createdAt: TODAY,
};
const LOCATIONS: readonly Location[] = [
  { id: "maison", libraryId: "l1", parentId: null, level: "building", name: "Maison", createdAt: TODAY },
  { id: "salon", libraryId: "l1", parentId: "maison", level: "room", name: "Salon", createdAt: TODAY },
  { id: "etagere", libraryId: "l1", parentId: "salon", level: "shelf", name: "Étagère A", createdAt: TODAY },
];

function book(overrides: Partial<Book> & { id: string; libraryId: string; title: string }): Book {
  return {
    author: "Autrice",
    isbn: null,
    status: "to-read",
    rating: null,
    review: null,
    description: null,
    tags: [],
    cover: null,
    locationId: null,
    addedOn: "2024-02-14",
    startedOn: null,
    finishedOn: null,
    ...overrides,
  };
}

function makeLibraries(): LibrarySummary[] {
  return [
    { id: "l1", ownerId: USER.id, name: "Mon carnet", createdAt: TODAY, role: "owner", ownerName: USER.displayName, isDefault: true },
    { id: "l2", ownerId: USER.id, name: "Romans", createdAt: TODAY, role: "owner", ownerName: USER.displayName, isDefault: false },
  ];
}

function makeBooks(): Record<string, Book[]> {
  return {
    l1: [
      book({
        id: "dune",
        libraryId: "l1",
        title: "Dune",
        author: "Frank Herbert",
        isbn: "9782266307307",
        description: "Sur Arrakis, planète désertique.",
        cover: "https://exemple.test/dune.jpg",
        status: "read",
        rating: 5,
        tags: ["classique", "science-fiction"],
        locationId: "etagere",
      }),
      book({
        id: "peste",
        libraryId: "l1",
        title: "La Peste",
        author: "Albert Camus",
        status: "reading",
        tags: ["classique"],
        addedOn: "2024-02-15",
      }),
    ],
    l2: [
      book({
        id: "1984",
        libraryId: "l2",
        title: "1984",
        author: "George Orwell",
        status: "read",
        rating: 5,
      }),
    ],
  };
}

function installMobileMedia(): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === MOBILE_MEDIA_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function createApi(options: { libraries?: LibrarySummary[]; books?: Record<string, Book[]> } = {}) {
  const libraries = options.libraries ?? makeLibraries();
  const booksByLibrary = options.books ?? makeBooks();
  const api: LibraryApi = {
    getCurrentUser: vi.fn(async () => USER),
    register: vi.fn(async () => USER),
    login: vi.fn(async () => USER),
    logout: vi.fn(async () => {}),
    getThemePreferences: vi.fn(async () => ({ activeThemeId: "carnet", customThemes: [] })),
    updateThemePreferences: vi.fn(async (p) => p),
    listLibraries: vi.fn(async () => [...libraries]),
    createLibrary: vi.fn(async ({ name }) => {
      const created: LibrarySummary = {
        id: `l-${libraries.length + 1}`,
        ownerId: USER.id,
        name,
        createdAt: TODAY,
        role: "owner",
        ownerName: USER.displayName,
        isDefault: libraries.length === 0,
      };
      libraries.push(created);
      booksByLibrary[created.id] = [];
      return created;
    }),
    updateLibrary: vi.fn(async (id, { name }) => {
      const found = libraries.find((item) => item.id === id)!;
      found.name = name;
      return { ...found };
    }),
    deleteLibrary: vi.fn(async (id) => {
      const index = libraries.findIndex((item) => item.id === id);
      if (index >= 0) libraries.splice(index, 1);
      delete booksByLibrary[id];
    }),
    setDefaultLibrary: vi.fn(async (id) => {
      for (let i = 0; i < libraries.length; i += 1) {
        const lib = libraries[i]!;
        libraries[i] = { ...lib, isDefault: lib.id === id };
      }
    }),
    listLibraryMembers: vi.fn(async () => ({
      members: [{ userId: USER.id, displayName: USER.displayName, role: "owner" as const, joinedAt: TODAY }],
      invitations: [],
    })),
    inviteMember: vi.fn(async () => ({ id: "inv-new", libraryId: "l1", email: "ami@exemple.test", createdAt: TODAY })),
    cancelInvitation: vi.fn(async () => {}),
    removeMember: vi.fn(async () => {}),
    leaveLibrary: vi.fn(async () => {}),
    listInvitations: vi.fn(async () => [INVITATION]),
    acceptInvitation: vi.fn(async () => {}),
    declineInvitation: vi.fn(async () => {}),
    listBooks: vi.fn(async (libraryId) => [...(booksByLibrary[libraryId] ?? [])]),
    listLoans: vi.fn(async () => ({ loans: [], today: TODAY })),
    createLoan: vi.fn(async () => { throw new Error("non attendu"); }),
    updateLoan: vi.fn(async () => { throw new Error("non attendu"); }),
    returnLoan: vi.fn(async () => { throw new Error("non attendu"); }),
    deleteLoan: vi.fn(async () => {}),
    retrieveCover: vi.fn(async () => ({ cover: "/api/covers/isbn/9782070368228" })),
    getCoverMetadata: vi.fn(async () => null),
    uploadCover: vi.fn(async () => ({ cover: "/api/covers/uploads/1" })),
    listLocations: vi.fn(async (libraryId) => (libraryId === "l1" ? [...LOCATIONS] : [])),
    createLocation: vi.fn(async (libraryId, payload) => ({
      id: "loc-new",
      libraryId,
      parentId: payload.parentId ?? null,
      level: "building" as const,
      name: payload.name,
      createdAt: TODAY,
    })),
    updateLocation: vi.fn(async (_libraryId, id, payload) => ({
      ...LOCATIONS.find((l) => l.id === id)!,
      name: payload.name,
    })),
    deleteLocation: vi.fn(async () => {}),
    createBook: vi.fn(async (libraryId, payload) => {
      const created = book({
        id: `b-${Date.now()}`,
        libraryId,
        title: payload.title,
        author: payload.author ?? "",
        status: payload.status ?? "to-read",
      });
      booksByLibrary[libraryId] = [created, ...(booksByLibrary[libraryId] ?? [])];
      return created;
    }),
    updateBook: vi.fn(async (libraryId, id, payload) => {
      const list = booksByLibrary[libraryId] ?? [];
      const existing = list.find((item) => item.id === id)!;
      const updated: Book = { ...existing, ...payload };
      booksByLibrary[libraryId] = list.map((item) => (item.id === id ? updated : item));
      return updated;
    }),
    deleteBook: vi.fn(async () => {}),
    searchMetadata: vi.fn(async () => []),
    askAssistant: vi.fn(async () => ({
      answer: "Réponse",
      books: [],
      externalBooks: [],
      scope: { libraryCount: 2, bookCount: 3 },
      generatedBy: "local" as const,
    })),
    getAssistantTranscription: vi.fn(async () => ({ available: false })),
    transcribeAssistantAudio: vi.fn(async () => ({ text: "" })),
    getAssistantVision: vi.fn(async () => ({ available: false })),
    readDescriptionPhoto: vi.fn(async () => ({ text: "" })),
  };
  return { api };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  installMobileMedia();
  vi.stubGlobal("scrollTo", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("carnet mobile — Épure + En ce moment", () => {
  it("affiche En ce moment, la recherche directe, les pilules 1-clic et les cartes compactes", async () => {
    const user = userEvent.setup();
    const { api } = createApi();
    render(<App api={api} />);

    expect(await screen.findByRole("heading", { name: "En ce moment" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filtres" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Navigation principale" })).toBeInTheDocument();

    // Terminer en un clic depuis En ce moment
    await user.click(screen.getByRole("button", { name: /Marquer .*La Peste.* comme lu/ }));
    await waitFor(() => expect(api.updateBook).toHaveBeenCalledWith("l1", "peste", { status: "read" }));
  });

  it("cherche directement, filtre via la feuille Filtres et change de vue mobile", async () => {
    const user = userEvent.setup();
    const { api } = createApi();
    render(<App api={api} />);

    await screen.findByRole("heading", { name: "Dune" });

    // Recherche directe sans ouvrir de feuille
    await user.type(screen.getByRole("searchbox"), "Dune");
    expect(screen.queryByRole("heading", { name: "En ce moment" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Dune" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Effacer la recherche" }));

    // Feuille Filtres + bascule vers vue liste compacte
    await user.click(screen.getByRole("button", { name: "Filtres" }));
    const dialog = screen.getByRole("dialog", { name: "Filtres et tri" });
    await user.click(within(dialog).getByRole("radio", { name: /Informations manquantes/ }));
    await user.click(within(dialog).getByRole("radio", { name: /Liste/ }));
    await user.click(within(dialog).getByRole("button", { name: /Voir 2 livres/ }));

    expect(window.localStorage.getItem(MOBILE_VIEW_KEY)).toBe("list");
    expect(window.localStorage.getItem(LIST_PREFERENCES_KEY)).toContain('"view":"grid"');
  });

  it("gère les bibliothèques, les emplacements et la déconnexion dans l'espace Réglages unifié", async () => {
    const user = userEvent.setup();
    const { api } = createApi();
    render(<App api={api} />);

    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("button", { name: /Réglages/ }));
    expect(screen.getByRole("heading", { name: "Réglages" })).toBeInTheDocument();

    // Créer une bibliothèque inline
    await user.click(screen.getByRole("button", { name: "Nouvelle bibliothèque" }));
    await user.type(screen.getByLabelText("Nom de la nouvelle bibliothèque"), "Essais");
    await user.click(screen.getByRole("button", { name: "Créer" }));
    expect(api.createLibrary).toHaveBeenCalledWith({ name: "Essais" });

    // Onglet Emplacements
    await user.click(screen.getByRole("tab", { name: "Emplacements" }));
    expect(screen.getByRole("heading", { name: "Emplacements" })).toBeInTheDocument();

    // Onglet Apparence + déconnexion
    await user.click(screen.getByRole("tab", { name: "Apparence" }));
    await user.click(screen.getByRole("button", { name: "Se déconnecter" }));
    await waitFor(() => expect(api.logout).toHaveBeenCalledTimes(1));
  });

  it("ouvre la fiche, change le statut et ajoute un livre depuis l'en-tête mobile", async () => {
    const user = userEvent.setup();
    const { api } = createApi();
    render(<App api={api} />);

    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: /Ouvrir la fiche de Dune/ }));
    expect(screen.getByRole("dialog", { name: "Dune" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Fermer la fiche" }));

    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = screen.getByRole("dialog", { name: "Ajouter un livre" });
    await user.type(within(dialog).getByRole("combobox", { name: /^Titre/ }), "Fondation");
    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    await waitFor(() => expect(api.createBook).toHaveBeenCalled());
  });
});
