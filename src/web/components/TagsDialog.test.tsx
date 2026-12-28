// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../../domain/types.js";
import type { LibrarySummary } from "../../shared/api.js";
import { TagsDialog } from "./TagsDialog.js";

afterEach(cleanup);

const LIBRARIES: readonly LibrarySummary[] = [
  {
    id: "l1",
    ownerId: "u1",
    name: "Mon carnet",
    createdAt: "2026-12-26T10:00:00.000Z",
    role: "owner",
    ownerName: "Albert",
    isDefault: true,
  },
  {
    id: "l2",
    ownerId: "u2",
    name: "Club de lecture",
    createdAt: "2026-12-26T10:00:00.000Z",
    role: "member",
    ownerName: "Camille",
    isDefault: false,
  },
];

const BOOKS: readonly Book[] = [
  book("b1", "l1", ["classique", "science-fiction"]),
  book("b2", "l1", ["classique"]),
  book("b3", "l2", ["fantasy"]),
];

function book(id: string, libraryId: string, tags: string[]): Book {
  return {
    id,
    libraryId,
    title: id,
    author: "Auteur",
    status: "to-read",
    isbn: null,
    rating: null,
    review: null,
    description: null,
    tags,
    cover: null,
    locationId: null,
    addedOn: "2026-12-26",
    startedOn: null,
    finishedOn: null,
  };
}

describe("TagsDialog", () => {
  it("groupe les tags par bibliothèque, filtre et renomme vers un autre tag", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn(async () => undefined);
    render(
      <TagsDialog
        open
        books={BOOKS}
        libraries={LIBRARIES}
        sheet={false}
        onApply={onApply}
        onClose={() => undefined}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Tags" });
    expect(within(dialog).getByText("3 tags dans 2 bibliothèques")).toBeInTheDocument();
    expect(within(dialog).getByText("classique")).toBeInTheDocument();
    expect(within(dialog).getByText("fantasy")).toBeInTheDocument();

    await user.type(within(dialog).getByRole("searchbox", { name: "Filtrer les tags" }), "science");
    expect(within(dialog).getByText("science-fiction")).toBeInTheDocument();
    expect(within(dialog).queryByText("fantasy")).not.toBeInTheDocument();

    await user.clear(within(dialog).getByRole("searchbox", { name: "Filtrer les tags" }));
    await user.click(within(dialog).getByRole("button", { name: "Renommer le tag classique" }));
    const input = within(dialog).getByLabelText("Nouveau nom pour le tag classique");
    await user.clear(input);
    await user.type(input, "  Littérature  ");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onApply).toHaveBeenCalledWith("classique", "littérature"));
    expect(await within(dialog).findByText("Le tag classique a été renommé en littérature.")).toBeInTheDocument();
  });

  it("refuse un nom vide et confirme la suppression du tag", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn(async () => undefined);
    render(
      <TagsDialog
        open
        books={BOOKS}
        libraries={LIBRARIES}
        sheet={false}
        onApply={onApply}
        onClose={() => undefined}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Tags" });
    await user.click(within(dialog).getByRole("button", { name: "Renommer le tag classique" }));
    await user.clear(within(dialog).getByLabelText("Nouveau nom pour le tag classique"));
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Le nom du tag est obligatoire.");
    expect(onApply).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Supprimer le tag classique" }));
    const confirm = within(dialog).getByRole("group", { name: "Supprimer le tag classique" });
    expect(confirm).toHaveTextContent("Retirer le tag classique de 2 livres");
    await user.click(within(confirm).getByRole("button", { name: "Supprimer le tag" }));
    await waitFor(() => expect(onApply).toHaveBeenCalledWith("classique", null));
  });

  it("affiche l'erreur renvoyée par la mise à jour", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn(async () => {
      throw new Error("Serveur indisponible.");
    });
    render(
      <TagsDialog
        open
        books={BOOKS}
        libraries={LIBRARIES}
        sheet={false}
        onApply={onApply}
        onClose={() => undefined}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Tags" });
    await user.click(within(dialog).getByRole("button", { name: "Renommer le tag fantasy" }));
    await user.clear(within(dialog).getByLabelText("Nouveau nom pour le tag fantasy"));
    await user.type(within(dialog).getByLabelText("Nouveau nom pour le tag fantasy"), "science-fiction");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Serveur indisponible.");
  });
});
