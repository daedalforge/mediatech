// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import type { BookMetadata, CreateBookPayload } from "../../shared/api.js";
import type { IsbnScanOptions, IsbnScanSession } from "../isbn-scan.js";
import { BookFormDialog } from "./BookFormDialog.js";

afterEach(cleanup);

const LA_PESTE: BookMetadata = {
  title: "La Peste",
  author: "Albert Camus",
  isbn: "9782070368228",
  description: "Un roman.",
  tags: ["roman"],
  cover: "/api/covers/isbn/9782070368228",
};

interface Harness {
  readonly startScan: Mock<(options: IsbnScanOptions) => Promise<IsbnScanSession>>;
  readonly onSearchMetadata: Mock<(query: string) => Promise<BookMetadata[]>>;
  readonly onCreate: Mock<(payload: CreateBookPayload) => Promise<void>>;
  readonly onClose: Mock<() => void>;
  options: IsbnScanOptions | null;
}

function renderForm(
  searchResults: BookMetadata[] | (() => Promise<BookMetadata[]>),
): Harness {
  const harness: Harness = {
    options: null,
    startScan: vi.fn<(options: IsbnScanOptions) => Promise<IsbnScanSession>>(async (options) => {
      harness.options = options;
      return { stop: vi.fn() };
    }),
    onSearchMetadata: vi.fn<(query: string) => Promise<BookMetadata[]>>(async () =>
      typeof searchResults === "function" ? searchResults() : searchResults,
    ),
    onCreate: vi.fn<(payload: CreateBookPayload) => Promise<void>>(async () => undefined),
    onClose: vi.fn<() => void>(),
  };
  render(
    <BookFormDialog
      open
      mode="add"
      book={null}
      onClose={harness.onClose}
      onCreate={harness.onCreate}
      onUpdate={vi.fn(async () => undefined)}
      onSearchMetadata={harness.onSearchMetadata}
      onRetrieveCover={vi.fn(async () => ({ cover: "/api/covers/isbn/x" }))}
      onUploadCover={vi.fn(async () => ({ cover: "/api/covers/uploads/x" }))}
      startScan={harness.startScan}
    />,
  );
  return harness;
}

async function openScanner(harness: Harness): Promise<void> {
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: "Scanner l’ISBN avec la caméra" }),
  );
  await waitFor(() => expect(harness.startScan).toHaveBeenCalledTimes(1));
}

describe("BookFormDialog — scan d'ISBN", () => {
  it("préremplit le formulaire quand l'ISBN scanné donne un seul résultat", async () => {
    const harness = renderForm([LA_PESTE]);
    await openScanner(harness);
    expect(screen.getByRole("dialog", { name: "Scanner l’ISBN" })).toBeInTheDocument();

    harness.options?.onDetected("9782070368228");

    await waitFor(() =>
      expect(screen.getByLabelText("Titre")).toHaveValue("La Peste"),
    );
    expect(harness.onSearchMetadata).toHaveBeenCalledWith("9782070368228");
    expect(screen.getByLabelText("Auteur")).toHaveValue("Albert Camus");
    expect(screen.getByLabelText("ISBN")).toHaveValue("9782070368228");
    expect(screen.getByLabelText("Tags")).toHaveValue("roman");
    expect(screen.getByLabelText("Description")).toHaveValue("Un roman.");
    expect(screen.getByText(/Informations préremplies/)).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Scanner l’ISBN" }),
    ).not.toBeInTheDocument();
  });

  it("garde l'ISBN scanné et propose le formulaire si aucun livre n'est trouvé", async () => {
    const harness = renderForm([]);
    await openScanner(harness);

    harness.options?.onDetected("9782070368228");

    expect(
      await screen.findByText(
        "Aucun livre trouvé pour cet ISBN. Complétez la fiche manuellement.",
      ),
    ).toBeInTheDocument();
    expect(harness.onSearchMetadata).toHaveBeenCalledWith("9782070368228");
    expect(screen.getByLabelText("ISBN")).toHaveValue("9782070368228");
    expect(screen.getByLabelText("Titre")).toHaveValue("");
  });

  it("laisse choisir quand plusieurs livres correspondent à l'ISBN scanné", async () => {
    const harness = renderForm([
      LA_PESTE,
      { ...LA_PESTE, title: "La Peste (autre édition)", isbn: "9782070368229" },
    ]);
    await openScanner(harness);

    harness.options?.onDetected("9782070368228");

    expect(
      await screen.findByText(
        "2 résultats dans le catalogue. Choisissez un livre pour préremplir le formulaire.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Titre")).toHaveValue("");
    expect(
      screen.getByRole("button", {
        name: "Préremplir le formulaire avec La Peste, de Albert Camus",
      }),
    ).toBeInTheDocument();
  });

  it("signale une recherche indisponible et conserve l'ISBN scanné", async () => {
    const harness = renderForm(() => Promise.reject(new Error("Service indisponible.")));
    await openScanner(harness);

    harness.options?.onDetected("9782070368228");

    expect(
      await screen.findByText(
        "Service indisponible. Vous pouvez compléter la fiche manuellement.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("ISBN")).toHaveValue("9782070368228");
  });

  it("ignore un ISBN invalide remonté par le scanner", async () => {
    const harness = renderForm([LA_PESTE]);
    await openScanner(harness);

    harness.options?.onDetected("pas-un-isbn");

    await waitFor(() =>
      expect(screen.getByLabelText("ISBN")).toHaveValue(""),
    );
    expect(harness.onSearchMetadata).not.toHaveBeenCalled();
  });
});
