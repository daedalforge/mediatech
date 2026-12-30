// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Book, LoanView } from "../../domain/types.js";
import { LibraryControls } from "./LibraryControls.js";
import { MobileAppBar } from "./MobileAppBar.js";
import { MobileBookList } from "./MobileBookList.js";
import { NowReadingStrip } from "./NowReadingStrip.js";
import { ThemeProvider } from "../theme-context.js";

afterEach(cleanup);

function makeBook(overrides: Partial<Book> & { id: string; title: string }): Book {
  return {
    libraryId: "l1",
    author: "Frank Herbert",
    isbn: "9782266307307",
    status: "reading",
    rating: 5,
    review: null,
    description: null,
    tags: ["science-fiction"],
    cover: null,
    locationId: null,
    addedOn: "2024-02-14",
    startedOn: "2026-12-01",
    finishedOn: null,
    ...overrides,
  };
}

const ACTIVE_LOAN: LoanView = {
  id: "loan-1",
  bookId: "b1",
  direction: "lent",
  counterparty: "Thomas",
  loanedOn: "2026-12-01",
  dueOn: "2026-12-10",
  returnedOn: null,
  state: "overdue",
};

describe("MobileAppBar", () => {
  it("affiche le titre, le résumé, l'illustration et le bouton d'ajout", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(
      <ThemeProvider userId="u1">
        <MobileAppBar title="Mon carnet" summary="3 livres · 2 bibliothèques" canAdd onAdd={onAdd} />
      </ThemeProvider>,
    );

    expect(screen.getByRole("heading", { name: "Mon carnet" })).toBeInTheDocument();
    expect(screen.getByText("3 livres · 2 bibliothèques")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("affiche le contrôle de recherche optionnel quand demandé", async () => {
    const user = userEvent.setup();
    const onOpenControls = vi.fn();
    render(
      <ThemeProvider userId="u1">
        <MobileAppBar
          title="Mon carnet"
          canAdd={false}
          canOpenControls
          activeFilterCount={2}
          onOpenControls={onOpenControls}
          onAdd={vi.fn()}
        />
      </ThemeProvider>,
    );

    await user.click(screen.getByRole("button", { name: /Rechercher et filtrer, 2 critères actifs/ }));
    expect(onOpenControls).toHaveBeenCalledTimes(1);
  });
});

describe("MobileBookList", () => {
  it("ouvre la fiche, affiche le prêt et change le statut directement", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onStatusChange = vi.fn(async () => {});
    const books = [
      makeBook({ id: "b1", title: "Dune", status: "reading", rating: 5 }),
      makeBook({ id: "b2", title: "La Peste", author: "", status: "to-read", rating: null }),
    ];
    render(
      <MobileBookList
        books={books}
        loans={new Map([["b1", ACTIVE_LOAN]])}
        onOpen={onOpen}
        onStatusChange={onStatusChange}
      />,
    );

    expect(screen.getByText(/Thomas/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Ouvrir la fiche de Dune/ }));
    expect(onOpen).toHaveBeenCalledWith("b1", expect.any(HTMLElement));

    await user.selectOptions(screen.getByLabelText(/Statut de Dune/), "read");
    expect(onStatusChange).toHaveBeenCalledWith("b1", "read");
  });
});

describe("NowReadingStrip", () => {
  it("ne rend rien sans lecture en cours", () => {
    const { container } = render(
      <NowReadingStrip books={[]} onOpen={vi.fn()} onFinish={vi.fn(async () => {})} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("affiche les livres en cours et marque un livre comme lu en un clic", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onFinish = vi.fn(async () => {});
    render(
      <NowReadingStrip
        books={[makeBook({ id: "b1", title: "Dune", author: "Frank Herbert" })]}
        onOpen={onOpen}
        onFinish={onFinish}
      />,
    );

    expect(screen.getByRole("heading", { name: "En ce moment" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Ouvrir la fiche de Dune/ }));
    expect(onOpen).toHaveBeenCalledWith("b1", expect.any(HTMLElement));

    await user.click(screen.getByRole("button", { name: /Marquer .*Dune.* comme lu/ }));
    expect(onFinish).toHaveBeenCalledWith("b1", "read");
  });
});

describe("LibraryControls", () => {
  it("relie la recherche, les filtres, les pilules de statut/prêts et le sélecteur de vue", async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    const onStatusChange = vi.fn();
    const onToggleLoans = vi.fn();
    const onOpenFilters = vi.fn();
    const onViewChange = vi.fn();

    render(
      <LibraryControls
        query=""
        onQueryChange={onQueryChange}
        status="all"
        statusCounts={{ all: 4, "to-read": 1, reading: 1, read: 2 }}
        onStatusChange={onStatusChange}
        loanFilter="all"
        activeLoanCount={1}
        onToggleLoans={onToggleLoans}
        secondaryFilterCount={2}
        onOpenFilters={onOpenFilters}
        view="grid"
        onViewChange={onViewChange}
        showViewSwitch
      />,
    );

    await user.type(screen.getByRole("searchbox"), "D");
    expect(onQueryChange).toHaveBeenCalledWith("D");

    await user.click(screen.getByRole("button", { name: /Filtres, 2 actifs/ }));
    expect(onOpenFilters).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /En cours/ }));
    expect(onStatusChange).toHaveBeenCalledWith("reading");

    await user.click(screen.getByRole("button", { name: /Prêts/ }));
    expect(onToggleLoans).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("radio", { name: /Liste/ }));
    expect(onViewChange).toHaveBeenCalledWith("list");
  });
});
