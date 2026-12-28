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
    {
      id: "l1",
      ownerId: USER.id,
      name: "La bibliothèque du salon",
      createdAt: TODAY,
      role: "owner",
      ownerName: USER.displayName,
      isDefault: true,
    },
    {
      id: "l2",
      ownerId: USER.id,
      name: "Mon carnet",
      createdAt: TODAY,
      role: "owner",
      ownerName: USER.displayName,
      isDefault: false,
    },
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

function createFakeApi(initialLibraries: LibrarySummary[] = makeLibraries()) {
  let libraries = initialLibraries;
  const booksByLibrary = makeBooks();
  const calls = {
    updateBooks: [] as { libraryId: string; id: string; payload: unknown }[],
    setDefaults: [] as string[],
    logouts: 0,
  };
  const api = {
    getCurrentUser: vi.fn(async () => USER),
    listLibraries: vi.fn(async () => libraries),
    listInvitations: vi.fn(async () => [INVITATION]),
    listBooks: vi.fn(async (libraryId: string) => booksByLibrary[libraryId] ?? []),
    listLoans: vi.fn(async () => ({ today: TODAY, loans: [] })),
    listLocations: vi.fn(async () => LOCATIONS),
    listLibraryMembers: vi.fn(async () => ({
      members: [{ userId: USER.id, displayName: USER.displayName, role: "owner" as const, joinedAt: TODAY }],
      invitations: [],
    })),
    updateBook: vi.fn(async (libraryId: string, id: string, payload: Partial<Book>) => {
      calls.updateBooks.push({ libraryId, id, payload });
      const current = (booksByLibrary[libraryId] ?? []).find((item) => item.id === id);
      if (!current) throw new Error("Livre introuvable.");
      const updated = { ...current, ...payload };
      booksByLibrary[libraryId] = (booksByLibrary[libraryId] ?? []).map((item) =>
        item.id === id ? updated : item,
      );
      return updated;
    }),
    setDefaultLibrary: vi.fn(async (id: string) => {
      calls.setDefaults.push(id);
      libraries = libraries.map((library) => ({ ...library, isDefault: library.id === id }));
    }),
    logout: vi.fn(async () => {
      calls.logouts += 1;
    }),
    getCoverMetadata: vi.fn(async () => null),
  } as unknown as LibraryApi;
  return { api, calls };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.localStorage.setItem(
    LIST_PREFERENCES_KEY,
    JSON.stringify({ sort: "added-desc", view: "grid" }),
  );
  installMobileMedia();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function renderMobile() {
  const fake = createFakeApi();
  const view = render(<App api={fake.api} />);
  await screen.findByRole("heading", { level: 1, name: "La bibliothèque du salon" });
  await screen.findByText("Dune");
  return { ...fake, ...view };
}

describe("carnet mobile — cartes par défaut", () => {
  it("affiche les cartes par défaut et une barre mobile dédiée", async () => {
    const { container } = await renderMobile();

    expect(screen.getByRole("heading", { level: 1, name: "La bibliothèque du salon" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute("id", "page-title");
    expect(screen.getByRole("button", { name: /Rechercher et filtrer/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Réglages/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ajouter un livre" })).toBeInTheDocument();

    const panel = screen.getByRole("region", { name: "Livres filtrés" });
    expect(panel.querySelectorAll(".book-item")).toHaveLength(2);
    expect(container.querySelector(".books")).not.toBeNull();
    expect(container.querySelector(".mobile-book-list")).toBeNull();
    expect(within(panel).getByText("Maison › Salon › Étagère A")).toBeInTheDocument();
    expect(within(panel).getByText("science-fiction")).toBeInTheDocument();
    expect(container.querySelector(".site-header")).toBeNull();
    expect(container.querySelector(".masthead")).toBeNull();
    expect(container.querySelector(".filter-rail")).toBeNull();
    expect(container.querySelector(".list-controls")).toBeNull();
    expect(container.querySelector(".results-bar")).toBeNull();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();

    await waitFor(() => expect(window.localStorage.getItem(MOBILE_VIEW_KEY)).toBe("grid"));
    expect(JSON.parse(window.localStorage.getItem(LIST_PREFERENCES_KEY) ?? "{}")).toMatchObject({
      view: "grid",
    });
  });

  it("cherche, filtre et change de vue depuis la feuille unique", async () => {
    const user = userEvent.setup();
    const { container } = await renderMobile();

    await user.click(screen.getByRole("button", { name: /Rechercher et filtrer/ }));
    const dialog = await screen.findByRole("dialog", { name: "Rechercher et filtrer" });
    await user.type(within(dialog).getByRole("searchbox"), "Dune");
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Voir 1 livre" })).toBeInTheDocument(),
    );
    await user.click(within(dialog).getByRole("checkbox", { name: /#classique/ }));
    await user.click(within(dialog).getByRole("radio", { name: "Liste" }));
    await user.click(within(dialog).getByRole("button", { name: "Voir 1 livre" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rechercher et filtrer" })).not.toBeInTheDocument(),
    );

    expect(screen.getByText("1 résultat")).toBeInTheDocument();
    expect(screen.getByText("« Dune »")).toBeInTheDocument();
    expect(screen.getByText("#classique")).toBeInTheDocument();
    expect(container.querySelector(".books")).toBeNull();
    expect(container.querySelector(".mobile-book-list")).not.toBeNull();
    await waitFor(() => expect(window.localStorage.getItem(MOBILE_VIEW_KEY)).toBe("list"));

    await user.click(screen.getByRole("button", { name: "Effacer la recherche" }));
    expect(screen.getByText("#classique")).toBeInTheDocument();
    expect(screen.queryByText("« Dune »")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Effacer les filtres" }));
    await waitFor(() => expect(screen.queryByText("#classique")).not.toBeInTheDocument());
  });

  it("filtre les livres aux informations manquantes depuis la feuille", async () => {
    const user = userEvent.setup();
    await renderMobile();

    await user.click(screen.getByRole("button", { name: /Rechercher et filtrer/ }));
    const dialog = await screen.findByRole("dialog", { name: "Rechercher et filtrer" });
    await user.click(within(dialog).getByRole("radio", { name: /Informations manquantes/ }));
    await user.click(within(dialog).getByRole("button", { name: "Voir 1 livre" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rechercher et filtrer" })).not.toBeInTheDocument(),
    );

    expect(screen.getByText("La Peste")).toBeInTheDocument();
    expect(screen.queryByText("Dune")).not.toBeInTheDocument();
    expect(screen.getByText("Informations manquantes")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Retirer le filtre Informations manquantes" }),
    );
    expect(screen.getByText("Dune")).toBeInTheDocument();
  });

  it("choisit et gère les bibliothèques par les feuilles", async () => {
    const user = userEvent.setup();
    const { calls } = await renderMobile();
    const title = () => screen.getByRole("button", { name: "La bibliothèque du salon" });

    await user.click(title());
    let dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(dialog).getByRole("button", { name: /Mon carnet/ }));
    await screen.findByRole("heading", { level: 1, name: "Mon carnet" });
    expect(await screen.findByText("1984")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mon carnet" }));
    dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(dialog).getByRole("button", { name: "Nouvelle bibliothèque" }));
    let formDialog = await screen.findByRole("dialog", { name: "Nouvelle bibliothèque" });
    await user.click(within(formDialog).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nouvelle bibliothèque" })).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Mon carnet" }));
    dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(dialog).getByRole("button", { name: "Renommer" }));
    formDialog = await screen.findByRole("dialog", { name: "Renommer la bibliothèque" });
    await user.click(within(formDialog).getByRole("button", { name: "Annuler" }));

    await user.click(screen.getByRole("button", { name: "Mon carnet" }));
    dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(dialog).getByRole("button", { name: "Partager" }));
    const shareDialog = await screen.findByRole("dialog", { name: /Partager/ });
    expect(await within(shareDialog).findByText(USER.displayName)).toBeInTheDocument();
    await user.click(within(shareDialog).getByText("Fermer"));

    await user.click(screen.getByRole("button", { name: "Mon carnet" }));
    dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(dialog).getByRole("button", { name: "Supprimer" }));
    const deleteDialog = await screen.findByRole("dialog", { name: /Supprimer/ });
    await user.click(within(deleteDialog).getByRole("button", { name: "Annuler" }));

    await user.click(screen.getByRole("button", { name: "Mon carnet" }));
    dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(dialog).getByRole("button", { name: "Définir par défaut" }));
    await waitFor(() => expect(calls.setDefaults).toEqual(["l2"]));
    expect(await within(dialog).findByText("Bibliothèque par défaut")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Fermer" }));
  });

  it("ouvre les emplacements et se déconnecte depuis les réglages", async () => {
    const user = userEvent.setup();
    const { calls } = await renderMobile();

    await user.click(screen.getByRole("button", { name: "Réglages, 1 invitation en attente" }));
    let dialog = await screen.findByRole("dialog", { name: "Réglages" });
    expect(within(dialog).getByText(USER.displayName)).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Invitations en attente" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Fermer" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Réglages" })).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Réglages, 1 invitation en attente" }));
    dialog = await screen.findByRole("dialog", { name: "Réglages" });
    await user.click(within(dialog).getByRole("button", { name: "Gérer les emplacements" }));
    const locationsDialog = await screen.findByRole("dialog", { name: "Gérer les emplacements" });
    expect(within(locationsDialog).getByText("Maison")).toBeInTheDocument();
    await user.click(within(locationsDialog).getByText("Fermer"));

    await user.click(screen.getByRole("button", { name: "Réglages, 1 invitation en attente" }));
    dialog = await screen.findByRole("dialog", { name: "Réglages" });
    await user.click(within(dialog).getByRole("button", { name: "Se déconnecter" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Se connecter" })).toBeInTheDocument();
    expect(calls.logouts).toBe(1);
  });

  it("ouvre la fiche, change le statut et ajoute un livre depuis la pastille", async () => {
    const user = userEvent.setup();
    const { calls } = await renderMobile();

    await user.selectOptions(await screen.findByLabelText("Statut de Dune"), "reading");
    await waitFor(() =>
      expect(calls.updateBooks).toEqual([
        { libraryId: "l1", id: "dune", payload: { status: "reading" } },
      ]),
    );
    expect(await screen.findByLabelText("Statut de Dune")).toHaveValue("reading");

    await user.click(screen.getByRole("button", { name: /Ouvrir la fiche de Dune/ }));
    const bookDialog = await screen.findByRole("dialog", { name: "Dune" });
    await user.click(within(bookDialog).getByRole("button", { name: "Fermer la fiche" }));

    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const addDialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    await user.click(within(addDialog).getByRole("button", { name: "Annuler" }));
  });

  it("gère l'absence de bibliothèque par la feuille Bibliothèques", async () => {
    const user = userEvent.setup();
    const { api } = createFakeApi([]);
    render(<App api={api} />);
    await screen.findByRole("heading", { name: "Créez votre première bibliothèque." });
    expect(screen.getByRole("heading", { level: 1, name: "Mes bibliothèques" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rechercher et filtrer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ajouter un livre" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mes bibliothèques" }));
    const dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    expect(within(dialog).getByText("Aucune bibliothèque pour l’instant.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Nouvelle bibliothèque" })).toBeInTheDocument();
  });
});
