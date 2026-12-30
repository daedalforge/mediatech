// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Book, LoanView, Location, User } from "../../domain/types.js";
import type { InvitationForUser, LibraryMembersResponse, LibrarySummary } from "../../shared/api.js";
import type { LibraryApi } from "../api.js";
import { ThemeProvider } from "../theme-context.js";
import { SettingsSpace } from "./SettingsSpace.js";

afterEach(cleanup);

const TODAY = "2026-12-30";
const USER: User = { id: "u1", displayName: "Alex", email: "alex@exemple.test", createdAt: TODAY };
const LIBRARIES: LibrarySummary[] = [
  { id: "l1", ownerId: "u1", name: "Mon carnet", createdAt: TODAY, role: "owner", ownerName: "Alex", isDefault: true },
  { id: "l2", ownerId: "u2", name: "Romans de Camille", createdAt: TODAY, role: "member", ownerName: "Camille", isDefault: false },
];
const LOCATIONS: Location[] = [
  { id: "loc-1", libraryId: "l1", parentId: null, level: "building", name: "Maison", createdAt: TODAY },
  { id: "loc-2", libraryId: "l1", parentId: "loc-1", level: "room", name: "Salon", createdAt: TODAY },
];
const BOOKS: Book[] = [
  {
    id: "b1",
    libraryId: "l1",
    title: "Dune",
    author: "Frank Herbert",
    isbn: "9782266307307",
    status: "read",
    rating: 5,
    review: null,
    description: null,
    tags: ["roman", "sf"],
    cover: null,
    locationId: "loc-2",
    addedOn: TODAY,
    startedOn: null,
    finishedOn: TODAY,
  },
  {
    id: "b2",
    libraryId: "l1",
    title: "La Peste",
    author: "Albert Camus",
    isbn: null,
    status: "reading",
    rating: 4,
    review: null,
    description: null,
    tags: ["roman", "classique"],
    cover: null,
    locationId: null,
    addedOn: TODAY,
    startedOn: TODAY,
    finishedOn: null,
  },
];
const LOANS: LoanView[] = [
  { id: "ln-1", bookId: "b1", direction: "lent", counterparty: "Thomas", loanedOn: TODAY, dueOn: null, returnedOn: null, state: "active" },
];
const INVITATIONS: InvitationForUser[] = [
  { id: "inv-in", libraryId: "l3", libraryName: "BD de Marc", ownerName: "Marc", createdAt: TODAY },
];

function makeApi(): LibraryApi {
  const membersResponse: LibraryMembersResponse = {
    members: [
      { userId: "u1", displayName: "Alex", role: "owner", joinedAt: TODAY },
      { userId: "u2", displayName: "Camille", role: "member", joinedAt: TODAY },
    ],
    invitations: [{ id: "inv-p1", libraryId: "l1", email: "paul@exemple.test", createdAt: TODAY }],
  };
  return {
    listLibraryMembers: vi.fn(async () => membersResponse),
    inviteMember: vi.fn(async (_libId, payload) => ({
      id: "inv-new",
      libraryId: "l1",
      email: payload.email,
      createdAt: TODAY,
    })),
    cancelInvitation: vi.fn(async () => {}),
    removeMember: vi.fn(async () => {}),
    getThemePreferences: vi.fn(async () => ({ activeThemeId: "carnet", customThemes: [] })),
    updateThemePreferences: vi.fn(async (p) => p),
  } as unknown as LibraryApi;
}

function renderSettings(overrides: Partial<Parameters<typeof SettingsSpace>[0]> = {}) {
  const api = makeApi();
  const callbacks = {
    onCreateLibrary: vi.fn(async () => {}),
    onRenameLibrary: vi.fn(async () => {}),
    onDeleteLibrary: vi.fn(async () => {}),
    onLeaveLibrary: vi.fn(async () => {}),
    onSetDefaultLibrary: vi.fn(async () => {}),
    onViewLibraryBooks: vi.fn(),
    onCreateLocation: vi.fn(async () => {}),
    onRenameLocation: vi.fn(async () => {}),
    onDeleteLocation: vi.fn(async () => {}),
    onShowUnlocated: vi.fn(),
    onApplyTagAction: vi.fn(async () => {}),
    onFilterTag: vi.fn(),
    onAcceptInvitation: vi.fn(async () => {}),
    onDeclineInvitation: vi.fn(async () => {}),
    onNotify: vi.fn(),
    onInstallPromptConsumed: vi.fn(),
    onLogout: vi.fn(async () => {}),
  };

  render(
    <ThemeProvider api={api} userId={USER.id}>
      <SettingsSpace
        api={api}
        user={USER}
        libraries={LIBRARIES}
        locationLibraries={LIBRARIES}
        books={BOOKS}
        locations={LOCATIONS}
        loans={LOANS}
        invitations={INVITATIONS}
        invitationBusyId={null}
        installPrompt={null}
        appInstalled={false}
        loggingOut={false}
        {...callbacks}
        {...overrides}
      />
    </ThemeProvider>,
  );

  return { api, callbacks };
}

describe("SettingsSpace", () => {
  it("crée une bibliothèque, ouvre sa fiche avec stats, renomme, invite et supprime", async () => {
    const user = userEvent.setup();
    const { api, callbacks } = renderSettings();

    // Création inline
    await user.click(screen.getByRole("button", { name: "Nouvelle bibliothèque" }));
    await user.type(screen.getByLabelText("Nom de la nouvelle bibliothèque"), "Polars");
    await user.click(screen.getByRole("button", { name: "Créer" }));
    expect(callbacks.onCreateLibrary).toHaveBeenCalledWith("Polars");

    // Ouverture de la fiche bibliothèque + stats
    await user.click(screen.getByRole("button", { name: /Ouvrir la fiche de Mon carnet/ }));
    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(screen.getByText(/Lus \(50 %\)/)).toBeInTheDocument();
    await waitFor(() => expect(api.listLibraryMembers).toHaveBeenCalledWith("l1"));

    // Renommer
    const renameInput = screen.getByLabelText("Renommer la bibliothèque");
    await user.clear(renameInput);
    await user.type(renameInput, "Carnet principal");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(callbacks.onRenameLibrary).toHaveBeenCalledWith("l1", "Carnet principal");

    // Inviter, annuler une invitation, retirer un membre
    await user.type(screen.getByLabelText("Adresse e-mail à inviter"), "lea@exemple.test");
    await user.click(screen.getByRole("button", { name: "Inviter" }));
    expect(api.inviteMember).toHaveBeenCalledWith("l1", { email: "lea@exemple.test" });

    await user.click(screen.getAllByRole("button", { name: "Annuler" })[0]!);
    expect(api.cancelInvitation).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Retirer" }));
    expect(api.removeMember).toHaveBeenCalledWith("l1", "u2");

    // Voir les livres
    await user.click(screen.getByRole("button", { name: /Voir 2 livres/ }));
    expect(callbacks.onViewLibraryBooks).toHaveBeenCalledWith("l1");

    // Supprimer avec confirmation inline
    await user.click(screen.getByRole("button", { name: "Supprimer cette bibliothèque" }));
    await user.click(screen.getByRole("button", { name: "Supprimer la bibliothèque" }));
    expect(callbacks.onDeleteLibrary).toHaveBeenCalledWith("l1");
  });

  it("permet à un membre de définir par défaut et de quitter une bibliothèque partagée", async () => {
    const user = userEvent.setup();
    const { callbacks } = renderSettings();

    await user.click(screen.getByRole("button", { name: /Ouvrir la fiche de Romans de Camille/ }));
    await user.click(screen.getByRole("button", { name: "Définir par défaut" }));
    expect(callbacks.onSetDefaultLibrary).toHaveBeenCalledWith(LIBRARIES[1]);

    await user.click(screen.getByRole("button", { name: "Quitter cette bibliothèque" }));
    await user.click(screen.getByRole("button", { name: "Quitter la bibliothèque" }));
    expect(callbacks.onLeaveLibrary).toHaveBeenCalledWith(LIBRARIES[1]);
  });

  it("gère l'arborescence des emplacements (ajout, renommage, suppression et non rangés)", async () => {
    const user = userEvent.setup();
    const { callbacks } = renderSettings();

    await user.click(screen.getByRole("tab", { name: "Emplacements" }));
    await user.click(screen.getByRole("button", { name: /Voir 1 non rangé/ }));
    expect(callbacks.onShowUnlocated).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Ajouter un bâtiment dans Mon carnet" }));
    await user.type(screen.getByLabelText("Nom du bâtiment"), "Bureau");
    await user.click(screen.getByRole("button", { name: "Créer" }));
    expect(callbacks.onCreateLocation).toHaveBeenCalledWith("l1", null, "building", "Bureau");

    await user.click(screen.getByRole("button", { name: /Ajouter une étagère dans Mon carnet › Maison › Salon/ }));
    await user.type(screen.getByLabelText("Nom du sous-emplacement"), "Étagère A");
    await user.click(screen.getByRole("button", { name: "Créer" }));
    expect(callbacks.onCreateLocation).toHaveBeenCalledWith("l1", "loc-2", "shelf", "Étagère A");

    await user.click(screen.getByRole("button", { name: "Renommer Mon carnet › Maison" }));
    const rename = screen.getByLabelText("Nouveau nom pour Maison");
    await user.clear(rename);
    await user.type(rename, "Appartement");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(callbacks.onRenameLocation).toHaveBeenCalledWith(expect.objectContaining({ id: "loc-1" }), "Appartement");

    await user.click(screen.getByRole("button", { name: "Supprimer Mon carnet › Maison › Salon" }));
    await user.click(screen.getByRole("button", { name: "Supprimer" }));
    expect(callbacks.onDeleteLocation).toHaveBeenCalledWith(expect.objectContaining({ id: "loc-2" }));
  });

  it("filtre, renomme, fusionne et retire les tags", async () => {
    const user = userEvent.setup();
    const { callbacks } = renderSettings();

    await user.click(screen.getByRole("tab", { name: "Tags" }));
    await user.click(screen.getByRole("button", { name: /Voir les livres avec le tag #?sf/ }));
    expect(callbacks.onFilterTag).toHaveBeenCalledWith("sf");

    await user.click(screen.getByRole("button", { name: "Renommer le tag sf" }));
    const input = screen.getByLabelText("Nouveau nom pour le tag sf");
    await user.clear(input);
    await user.type(input, "science-fiction");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(callbacks.onApplyTagAction).toHaveBeenCalledWith("sf", "science-fiction");

    await user.click(screen.getByRole("button", { name: "Fusionner le tag classique" }));
    await user.click(screen.getByRole("button", { name: "Fusionner" }));
    expect(callbacks.onApplyTagAction).toHaveBeenCalledWith("classique", expect.any(String));

    await user.click(screen.getByRole("button", { name: "Supprimer le tag roman" }));
    await user.click(screen.getByRole("button", { name: "Supprimer le tag" }));
    expect(callbacks.onApplyTagAction).toHaveBeenCalledWith("roman", null);
  });

  it("gère le partage, les invitations, l'apparence et la déconnexion", async () => {
    const user = userEvent.setup();
    const { callbacks } = renderSettings();

    await user.click(screen.getByRole("tab", { name: "Partage (1)" }));
    await user.click(screen.getByRole("button", { name: /Accepter/ }));
    expect(callbacks.onAcceptInvitation).toHaveBeenCalledWith(INVITATIONS[0]);

    await user.click(screen.getByRole("tab", { name: "Apparence" }));
    expect(screen.getByText("Alex")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Se déconnecter" }));
    expect(callbacks.onLogout).toHaveBeenCalledTimes(1);
  });
});
