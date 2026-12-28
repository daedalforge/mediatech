// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Book, LoanView, Location, User } from "../../domain/types.js";
import type { InvitationForUser, LibrarySummary } from "../../shared/api.js";
import type { FacetSelection } from "../list-query.js";
import { LocationSelect } from "./LocationSelect.js";
import { MobileAppBar } from "./MobileAppBar.js";
import { MobileBookList } from "./MobileBookList.js";
import { MobileControlsDialog } from "./MobileControlsDialog.js";
import { MobileLibrariesDialog } from "./MobileLibrariesDialog.js";
import { MobileListSummary } from "./MobileListSummary.js";
import { MobileSettingsDialog } from "./MobileSettingsDialog.js";
import { SearchBox } from "./SearchBox.js";

afterEach(cleanup);

const TODAY = "2026-12-26";
const USER: User = {
  id: "u1",
  displayName: "Alex",
  email: "alex@exemple.test",
  createdAt: TODAY,
};
const LIBRARIES: readonly LibrarySummary[] = [
  {
    id: "l1",
    ownerId: "u1",
    name: "La bibliothèque du salon",
    createdAt: TODAY,
    role: "owner",
    ownerName: "Alex",
    isDefault: true,
  },
  {
    id: "l2",
    ownerId: "u1",
    name: "Mon carnet",
    createdAt: TODAY,
    role: "owner",
    ownerName: "Alex",
    isDefault: false,
  },
  {
    id: "l3",
    ownerId: "u2",
    name: "Romans de Camille",
    createdAt: TODAY,
    role: "member",
    ownerName: "Camille",
    isDefault: false,
  },
];
const LOCATIONS: readonly Location[] = [
  { id: "maison", libraryId: "l1", parentId: null, level: "building", name: "Maison", createdAt: TODAY },
  { id: "salon", libraryId: "l1", parentId: "maison", level: "room", name: "Salon", createdAt: TODAY },
  { id: "etagere", libraryId: "l1", parentId: "salon", level: "shelf", name: "Étagère A", createdAt: TODAY },
];
const BOOKS: readonly Book[] = [
  {
    id: "b1",
    libraryId: "l1",
    title: "Dune",
    author: "Frank Herbert",
    isbn: "9782266307307",
    status: "read",
    rating: 5,
    review: "Relu avec plaisir.",
    description: "Sur Arrakis.",
    tags: ["classique", "science-fiction"],
    cover: null,
    locationId: "etagere",
    addedOn: "2024-02-14",
    startedOn: "2024-02-20",
    finishedOn: "2024-03-12",
  },
  {
    id: "b2",
    libraryId: "l1",
    title: "Sans auteur",
    author: "",
    isbn: null,
    status: "to-read",
    rating: null,
    review: null,
    description: null,
    tags: [],
    cover: null,
    locationId: null,
    addedOn: "2024-02-15",
    startedOn: null,
    finishedOn: null,
  },
];
const LOANS: ReadonlyMap<string, LoanView> = new Map([
  [
    "b1",
    {
      id: "loan-1",
      bookId: "b1",
      direction: "lent",
      counterparty: "Camille",
      loanedOn: "2026-12-20",
      dueOn: "2027-01-10",
      returnedOn: null,
      state: "active",
    },
  ],
]);
const FACETS: FacetSelection = { tags: new Set(["classique"]), rating: "four-plus" };
const INVITATION: InvitationForUser = {
  id: "inv-1",
  libraryId: "l3",
  libraryName: "Romans de Camille",
  ownerName: "Camille",
  createdAt: TODAY,
};

function renderBookList(overrides: Partial<{ onOpen: (id: string, trigger: HTMLElement) => void; onStatusChange: (id: string, status: "to-read" | "reading" | "read") => Promise<void> }> = {}) {
  const onOpen = overrides.onOpen ?? vi.fn();
  const onStatusChange = overrides.onStatusChange ?? vi.fn(async () => {});
  render(
    <MobileBookList books={BOOKS} loans={LOANS} onOpen={onOpen} onStatusChange={onStatusChange} />,
  );
  return { onOpen, onStatusChange };
}

describe("MobileBookList", () => {
  it("ouvre la fiche et change le statut d’une ligne compacte", async () => {
    const user = userEvent.setup();
    const { onOpen, onStatusChange } = renderBookList();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: /Ouvrir la fiche de Dune/ }));
    expect(onOpen).toHaveBeenCalledWith("b1", expect.any(HTMLElement));
    await user.selectOptions(screen.getByLabelText("Statut de Dune"), "reading");
    expect(onStatusChange).toHaveBeenCalledWith("b1", "reading");
    expect(screen.getByRole("img", { name: "Note : 5 sur 5" })).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /Note :/ })).toHaveLength(1);
    expect(screen.getByText("Prêté à Camille")).toBeInTheDocument();
  });
});

describe("SearchBox", () => {
  it("efface la recherche et remet le focus dans le champ", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SearchBox
        inputId="search-test"
        formLabel="Rechercher dans vos livres"
        label="Rechercher"
        placeholder="Titre"
        value="dune"
        onChange={onChange}
      />,
    );
    const input = screen.getByRole("searchbox", { name: "Rechercher" });
    await user.click(screen.getByRole("button", { name: "Effacer la recherche" }));
    expect(onChange).toHaveBeenCalledWith("");
    expect(input).toHaveFocus();
  });
});

describe("LocationSelect", () => {
  it("propose tous les emplacements, les non rangés et les compteurs", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <LocationSelect
        locations={LOCATIONS}
        books={BOOKS}
        filter={{ kind: "location", locationId: "salon" }}
        onChange={onChange}
      />,
    );
    const select = screen.getByRole("combobox", { name: "Filtrer par emplacement" });
    expect(select).toHaveValue("salon");
    expect(screen.getByRole("option", { name: "Tous les emplacements (2)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Non rangés (1)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Maison (1)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Maison › Salon › Étagère A (1)" })).toBeInTheDocument();
    await user.selectOptions(select, "unlocated");
    expect(onChange).toHaveBeenCalledWith({ kind: "unlocated" });
    await user.selectOptions(select, "all");
    expect(onChange).toHaveBeenCalledWith({ kind: "all" });
    await user.selectOptions(select, "etagere");
    expect(onChange).toHaveBeenCalledWith({ kind: "location", locationId: "etagere" });
  });
});

describe("MobileListSummary", () => {
  it("résume et retire chaque critère actif", async () => {
    const user = userEvent.setup();
    const onRemoveQuery = vi.fn();
    const onRemoveStatus = vi.fn();
    const onRemoveTag = vi.fn();
    const onRemoveRating = vi.fn();
    const onRemoveLocation = vi.fn();
    const onRemoveInfo = vi.fn();
    const onRemoveLoan = vi.fn();
    const onClearFilters = vi.fn();
    render(
      <MobileListSummary
        query="dune"
        status="reading"
        facets={FACETS}
        tagOrder={["classique", "science-fiction"]}
        locationLabel="Maison › Salon › Étagère A"
        infoFilter="missing"
        loanFilter="lent"
        visibleCount={1}
        canClearFilters
        onRemoveQuery={onRemoveQuery}
        onRemoveStatus={onRemoveStatus}
        onRemoveTag={onRemoveTag}
        onRemoveRating={onRemoveRating}
        onRemoveLocation={onRemoveLocation}
        onRemoveInfo={onRemoveInfo}
        onRemoveLoan={onRemoveLoan}
        onClearFilters={onClearFilters}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("1 résultat");
    await user.click(screen.getByRole("button", { name: "Effacer la recherche" }));
    await user.click(screen.getByRole("button", { name: "Retirer le filtre En cours" }));
    await user.click(screen.getByRole("button", { name: "Retirer le filtre classique" }));
    await user.click(screen.getByRole("button", { name: "Retirer le filtre 4 étoiles et plus" }));
    await user.click(screen.getByRole("button", { name: "Retirer le filtre d’emplacement" }));
    await user.click(
      screen.getByRole("button", { name: "Retirer le filtre Informations manquantes" }),
    );
    await user.click(screen.getByRole("button", { name: "Retirer le filtre Prêtés" }));
    await user.click(screen.getByRole("button", { name: "Effacer les filtres" }));
    expect(onRemoveQuery).toHaveBeenCalledTimes(1);
    expect(onRemoveStatus).toHaveBeenCalledTimes(1);
    expect(onRemoveTag).toHaveBeenCalledWith("classique");
    expect(onRemoveRating).toHaveBeenCalledTimes(1);
    expect(onRemoveLocation).toHaveBeenCalledTimes(1);
    expect(onRemoveInfo).toHaveBeenCalledTimes(1);
    expect(onRemoveLoan).toHaveBeenCalledTimes(1);
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it("ne s'affiche pas sans critère actif", () => {
    const { container } = render(
      <MobileListSummary
        query="  "
        status="all"
        facets={{ tags: new Set(), rating: "all" }}
        tagOrder={[]}
        locationLabel={null}
        infoFilter="all"
        loanFilter="all"
        visibleCount={13}
        canClearFilters={false}
        onRemoveQuery={() => undefined}
        onRemoveStatus={() => undefined}
        onRemoveTag={() => undefined}
        onRemoveRating={() => undefined}
        onRemoveLocation={() => undefined}
        onRemoveInfo={() => undefined}
        onRemoveLoan={() => undefined}
        onClearFilters={() => undefined}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("MobileAppBar", () => {
  it("affiche le titre, les actions et leurs compteurs", async () => {
    const user = userEvent.setup();
    const onOpenLibraries = vi.fn();
    const onOpenControls = vi.fn();
    const onOpenSettings = vi.fn();
    const onOpenAssistant = vi.fn();
    const { rerender } = render(
      <MobileAppBar
        title="La bibliothèque du salon"
        canOpenLibraries
        canOpenControls
        canOpenAssistant
        activeFilterCount={2}
        invitationsCount={1}
        onOpenLibraries={onOpenLibraries}
        onOpenControls={onOpenControls}
        onOpenSettings={onOpenSettings}
        onOpenAssistant={onOpenAssistant}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "La bibliothèque du salon" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "La bibliothèque du salon" }));
    await user.click(screen.getByRole("button", { name: "Rechercher et filtrer, 2 critères actifs" }));
    await user.click(screen.getByRole("button", { name: "Réglages, 1 invitation en attente" }));
    const assistantButton = screen.getByRole("button", { name: "Ouvrir le bibliothécaire" });
    await user.click(assistantButton);
    expect(onOpenLibraries).toHaveBeenCalledTimes(1);
    expect(onOpenControls).toHaveBeenCalledTimes(1);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(onOpenAssistant).toHaveBeenCalledWith(assistantButton);

    rerender(
      <MobileAppBar
        title="Mes bibliothèques"
        canOpenLibraries={false}
        canOpenControls={false}
        canOpenAssistant={false}
        activeFilterCount={0}
        invitationsCount={0}
        onOpenLibraries={onOpenLibraries}
        onOpenControls={onOpenControls}
        onOpenSettings={onOpenSettings}
        onOpenAssistant={onOpenAssistant}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Mes bibliothèques" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rechercher et filtrer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ouvrir le bibliothécaire" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Réglages" })).toBeInTheDocument();
  });
});

describe("MobileControlsDialog", () => {
  function renderControls(overrides: Partial<Parameters<typeof MobileControlsDialog>[0]> = {}) {
    const callbacks = {
      onQueryChange: vi.fn(),
      onStatusChange: vi.fn(),
      onTagChange: vi.fn(),
      onRatingChange: vi.fn(),
      onInfoChange: vi.fn(),
      onLoanChange: vi.fn(),
      onLocationChange: vi.fn(),
      onSortChange: vi.fn(),
      onViewChange: vi.fn(),
      onClearFilters: vi.fn(),
      onClose: vi.fn(),
    };
    const props = {
      open: true,
      query: "dune",
      onQueryChange: callbacks.onQueryChange,
      status: "all" as const,
      statusCounts: { all: 2, "to-read": 1, reading: 1, read: 0 },
      onStatusChange: callbacks.onStatusChange,
      facets: FACETS,
      tagOptions: ["classique", "science-fiction"],
      tagCounts: { classique: 1, "science-fiction": 1 },
      ratingCounts: { all: 2, "four-plus": 1, unrated: 1 },
      infoFilter: "all" as const,
      infoCounts: { all: 2, missing: 1 },
      loanFilter: "all" as const,
      loanCounts: { all: 2, lent: 1, borrowed: 0, overdue: 0, none: 1 },
      locations: LOCATIONS,
      locationScopeBooks: BOOKS,
      locationFilter: { kind: "unlocated" as const },
      onLocationChange: callbacks.onLocationChange,
      sort: "added-desc" as const,
      onSortChange: callbacks.onSortChange,
      view: "list" as const,
      onViewChange: callbacks.onViewChange,
      visibleCount: 1,
      canClearFilters: true,
      onTagChange: callbacks.onTagChange,
      onRatingChange: callbacks.onRatingChange,
      onInfoChange: callbacks.onInfoChange,
      onLoanChange: callbacks.onLoanChange,
      onClearFilters: callbacks.onClearFilters,
      onClose: callbacks.onClose,
      ...overrides,
    };
    render(<MobileControlsDialog {...props} />);
    return callbacks;
  }

  it("transmet recherche, facettes, emplacement, tri et vue", async () => {
    const user = userEvent.setup();
    const callbacks = renderControls({ query: "" });
    const dialog = screen.getByRole("dialog", { name: "Rechercher et filtrer" });
    await user.type(within(dialog).getByRole("searchbox"), "x");
    expect(callbacks.onQueryChange).toHaveBeenCalledWith("x");

    await user.click(within(dialog).getByRole("radio", { name: /À lire/ }));
    expect(callbacks.onStatusChange).toHaveBeenCalledWith("to-read");

    await user.click(within(dialog).getByRole("checkbox", { name: /#classique/ }));
    expect(callbacks.onTagChange).toHaveBeenCalledWith("classique", false);

    await user.click(within(dialog).getByRole("radio", { name: /Non notés/ }));
    expect(callbacks.onRatingChange).toHaveBeenCalledWith("unrated");

    await user.click(within(dialog).getByRole("radio", { name: /Informations manquantes/ }));
    expect(callbacks.onInfoChange).toHaveBeenCalledWith("missing");

    await user.click(within(dialog).getByRole("radio", { name: /Prêtés/ }));
    expect(callbacks.onLoanChange).toHaveBeenCalledWith("lent");

    await user.selectOptions(
      within(dialog).getByRole("combobox", { name: "Filtrer par emplacement" }),
      "salon",
    );
    expect(callbacks.onLocationChange).toHaveBeenCalledWith({
      kind: "location",
      locationId: "salon",
    });

    await user.selectOptions(
      within(dialog).getByRole("combobox", { name: "Trier les livres" }),
      "title-asc",
    );
    expect(callbacks.onSortChange).toHaveBeenCalledWith("title-asc");

    await user.click(within(dialog).getByRole("radio", { name: "Grille" }));
    expect(callbacks.onViewChange).toHaveBeenCalledWith("grid");

    await user.click(within(dialog).getByRole("button", { name: "Effacer les filtres" }));
    expect(callbacks.onClearFilters).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole("button", { name: "Voir 1 livre" }));
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);
    await user.click(within(dialog).getByRole("button", { name: "Fermer" }));
    expect(callbacks.onClose).toHaveBeenCalledTimes(2);
  });

  it("affiche l'état sans résultat et le bouton désactivé", () => {
    renderControls({ visibleCount: 0, canClearFilters: false });
    const dialog = screen.getByRole("dialog", { name: "Rechercher et filtrer" });
    expect(within(dialog).getByRole("button", { name: "Voir les résultats" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Effacer les filtres" })).toBeDisabled();
  });
});

describe("MobileLibrariesDialog", () => {
  it("choisit, crée et gère les bibliothèques", async () => {
    const user = userEvent.setup();
    const callbacks = {
      onSelect: vi.fn(),
      onCreate: vi.fn(),
      onRename: vi.fn(),
      onDelete: vi.fn(),
      onShare: vi.fn(),
      onSetDefault: vi.fn(),
      onClose: vi.fn(),
    };
    const { rerender } = render(
      <MobileLibrariesDialog
        open
        libraries={LIBRARIES}
        activeLibrary={LIBRARIES[0] ?? null}
        {...callbacks}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Bibliothèques" });
    expect(within(dialog).getByRole("heading", { name: "Mes bibliothèques" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Partagées avec moi" })).toBeInTheDocument();
    expect(within(dialog).getByText("Partagée par Camille")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /Mon carnet/ }));
    expect(callbacks.onSelect).toHaveBeenCalledWith("l2");
    await user.click(within(dialog).getByRole("button", { name: /Romans de Camille/ }));
    expect(callbacks.onSelect).toHaveBeenCalledWith("l3");
    await user.click(within(dialog).getByRole("button", { name: "Nouvelle bibliothèque" }));
    await user.click(within(dialog).getByRole("button", { name: "Renommer" }));
    await user.click(within(dialog).getByRole("button", { name: "Partager" }));
    await user.click(within(dialog).getByRole("button", { name: "Supprimer" }));
    expect(callbacks.onCreate).toHaveBeenCalledTimes(1);
    expect(callbacks.onRename).toHaveBeenCalledWith(LIBRARIES[0]);
    expect(callbacks.onShare).toHaveBeenCalledWith(LIBRARIES[0]);
    expect(callbacks.onDelete).toHaveBeenCalledWith(LIBRARIES[0]);
    expect(within(dialog).getByText("Bibliothèque par défaut")).toBeInTheDocument();

    rerender(
      <MobileLibrariesDialog
        open
        libraries={LIBRARIES}
        activeLibrary={LIBRARIES[1] ?? null}
        {...callbacks}
      />,
    );
    const secondDialog = screen.getByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(secondDialog).getByRole("button", { name: "Définir par défaut" }));
    expect(callbacks.onSetDefault).toHaveBeenCalledWith(LIBRARIES[1]);

    rerender(
      <MobileLibrariesDialog
        open
        libraries={LIBRARIES}
        activeLibrary={LIBRARIES[2] ?? null}
        {...callbacks}
      />,
    );
    const sharedDialog = screen.getByRole("dialog", { name: "Bibliothèques" });
    expect(within(sharedDialog).queryByRole("button", { name: "Renommer" })).not.toBeInTheDocument();
    expect(within(sharedDialog).queryByRole("button", { name: "Supprimer" })).not.toBeInTheDocument();
    await user.click(within(sharedDialog).getByRole("button", { name: "Membres" }));
    expect(callbacks.onShare).toHaveBeenCalledWith(LIBRARIES[2]);
    await user.click(within(sharedDialog).getByRole("button", { name: "Fermer" }));
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);
  });

  it("propose la création quand aucune bibliothèque n'existe", () => {
    render(
      <MobileLibrariesDialog
        open
        libraries={[]}
        activeLibrary={null}
        onSelect={() => undefined}
        onCreate={() => undefined}
        onRename={() => undefined}
        onDelete={() => undefined}
        onShare={() => undefined}
        onSetDefault={() => undefined}
        onClose={() => undefined}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Bibliothèques" });
    expect(within(dialog).getByText("Aucune bibliothèque pour l’instant.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Nouvelle bibliothèque" })).toBeInTheDocument();
    expect(within(dialog).queryByText(/Gérer/)).not.toBeInTheDocument();
  });
});

describe("MobileSettingsDialog", () => {
  function renderSettings(overrides: Partial<Parameters<typeof MobileSettingsDialog>[0]> = {}) {
    const callbacks = {
      onAcceptInvitation: vi.fn(async () => {}),
      onDeclineInvitation: vi.fn(async () => {}),
      onManageLocations: vi.fn(),
      onLogout: vi.fn(async () => {}),
      onClose: vi.fn(),
    };
    const props = {
      open: true,
      user: USER,
      invitations: [INVITATION],
      invitationBusyId: null,
      onAcceptInvitation: callbacks.onAcceptInvitation,
      onDeclineInvitation: callbacks.onDeclineInvitation,
      canManageLocations: true,
      onManageLocations: callbacks.onManageLocations,
      installPrompt: null,
      appInstalled: false,
      onInstallPromptConsumed: vi.fn(),
      loggingOut: false,
      onLogout: callbacks.onLogout,
      onClose: callbacks.onClose,
      ...overrides,
    };
    render(<MobileSettingsDialog {...props} />);
    return callbacks;
  }

  it("regroupe compte, emplacements, installation, invitations et déconnexion", async () => {
    const user = userEvent.setup();
    const callbacks = renderSettings();
    const dialog = screen.getByRole("dialog", { name: "Réglages" });
    expect(within(dialog).getByText(USER.displayName)).toBeInTheDocument();
    expect(within(dialog).getByText(/alex@exemple.test/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Installer l’application" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Invitations en attente" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Gérer les emplacements" }));
    await user.click(within(dialog).getByRole("button", { name: "Se déconnecter" }));
    await user.click(within(dialog).getByRole("button", { name: /Accepter l’invitation/ }));
    await user.click(within(dialog).getByRole("button", { name: /Refuser l’invitation/ }));
    await user.click(within(dialog).getByRole("button", { name: "Fermer" }));

    expect(callbacks.onManageLocations).toHaveBeenCalledTimes(1);
    expect(callbacks.onLogout).toHaveBeenCalledTimes(1);
    expect(callbacks.onAcceptInvitation).toHaveBeenCalledWith(INVITATION);
    expect(callbacks.onDeclineInvitation).toHaveBeenCalledWith(INVITATION);
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);
  });

  it("masque les actions indisponibles et désactive la déconnexion", () => {
    renderSettings({
      invitations: [],
      canManageLocations: false,
      appInstalled: true,
      loggingOut: true,
    });
    const dialog = screen.getByRole("dialog", { name: "Réglages" });
    expect(within(dialog).queryByRole("button", { name: "Gérer les emplacements" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Installer l’application" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("heading", { name: "Invitations en attente" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Déconnexion…" })).toBeDisabled();
  });
});
