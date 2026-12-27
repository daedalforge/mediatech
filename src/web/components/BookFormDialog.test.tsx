// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import type { BookMetadata, CoverResponse, CreateBookPayload } from "../../shared/api.js";
import type { Book, Location } from "../../domain/types.js";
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
  readonly onRetrieveCover: Mock<(isbn: string) => Promise<CoverResponse>>;
  readonly onClose: Mock<() => void>;
  options: IsbnScanOptions | null;
}

function renderForm(
  searchResults: BookMetadata[] | (() => Promise<BookMetadata[]>),
  options: {
    readonly locations?: readonly Location[];
    readonly onRetrieveCover?: (isbn: string) => Promise<CoverResponse>;
    readonly mode?: "add" | "edit";
    readonly book?: Book | null;
    readonly existingBooks?: readonly Book[];
    readonly initialMetadata?: BookMetadata | null;
  } = {},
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
    onRetrieveCover: vi.fn<(isbn: string) => Promise<CoverResponse>>(
      options.onRetrieveCover ??
        (async (isbn) => ({ cover: `/api/covers/isbn/${isbn}` })),
    ),
    onClose: vi.fn<() => void>(),
  };
  render(
    <BookFormDialog
      open
      mode={options.mode ?? "add"}
      book={options.book ?? null}
      initialMetadata={options.initialMetadata ?? null}
      existingBooks={options.existingBooks ?? []}
      locations={options.locations ?? []}
      onClose={harness.onClose}
      onCreate={harness.onCreate}
      onUpdate={vi.fn(async () => undefined)}
      onSearchMetadata={harness.onSearchMetadata}
      onRetrieveCover={harness.onRetrieveCover}
      onUploadCover={vi.fn(async () => ({ cover: "/api/covers/uploads/x" }))}
      startScan={harness.startScan}
    />,
  );
  return harness;
}

const BOOK: Book = {
  id: "b1",
  libraryId: "l1",
  title: "La Peste",
  author: "Albert Camus",
  isbn: "9782070368228",
  status: "to-read",
  rating: null,
  review: null,
  description: null,
  tags: [],
  cover: null,
  locationId: null,
  addedOn: "2026-12-26",
  startedOn: null,
  finishedOn: null,
};

const LOCATIONS: readonly Location[] = [
  {
    id: "loc-maison",
    libraryId: "l1",
    parentId: null,
    level: "building",
    name: "Maison",
    createdAt: "2026-12-26T10:00:00.000Z",
  },
  {
    id: "loc-salon",
    libraryId: "l1",
    parentId: "loc-maison",
    level: "room",
    name: "Salon",
    createdAt: "2026-12-26T10:00:00.000Z",
  },
];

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

describe("BookFormDialog — livre déjà présent dans la bibliothèque", () => {
  it("signale le même ISBN et détaille le livre existant", async () => {
    const user = userEvent.setup();
    renderForm([], { existingBooks: [BOOK] });

    await user.type(screen.getByLabelText("ISBN"), "9782070368228");

    expect(
      await screen.findByText("Ce livre existe déjà dans la bibliothèque."),
    ).toBeInTheDocument();
    const notice = screen.getByText("même ISBN").closest(".duplicate-notice");
    expect(notice).toHaveTextContent("La Peste");
    expect(notice).toHaveTextContent("Albert Camus");
    expect(notice).toHaveTextContent("ISBN 9782070368228");
    expect(screen.getByText("même ISBN")).toBeInTheDocument();
  });

  it("reconnaît un ISBN-10 déjà présent sous sa forme ISBN-13", async () => {
    const user = userEvent.setup();
    renderForm([], { existingBooks: [{ ...BOOK, isbn: "2-07-036822-X" }] });

    await user.type(screen.getByLabelText("ISBN"), "9782070368228");

    expect(
      await screen.findByText("Ce livre existe déjà dans la bibliothèque."),
    ).toBeInTheDocument();
  });

  it("signale un même titre saisi à la main, sans tenir compte de la casse et des accents", async () => {
    const user = userEvent.setup();
    renderForm([], { existingBooks: [{ ...BOOK, title: "L'Étranger", isbn: null }] });

    await user.type(screen.getByLabelText("Titre"), "l’etranger");

    expect(
      await screen.findByText(
        "Un livre avec le même titre existe déjà dans la bibliothèque.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("même titre")).toBeInTheDocument();
    expect(screen.queryByText(/\(ISBN /)).not.toBeInTheDocument();
  });

  it("signale le livre après un scan d'ISBN", async () => {
    const harness = renderForm([], { existingBooks: [BOOK] });
    await openScanner(harness);

    harness.options?.onDetected("9782070368228");

    expect(
      await screen.findByText("Ce livre existe déjà dans la bibliothèque."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("ISBN")).toHaveValue("9782070368228");
  });

  it("signale le livre après le préremplissage depuis un résultat de recherche", async () => {
    const user = userEvent.setup();
    renderForm([LA_PESTE], { existingBooks: [BOOK] });

    await user.type(screen.getByLabelText("Titre, auteur ou ISBN"), "La Peste");
    await user.click(screen.getByRole("button", { name: "Rechercher" }));
    await user.click(
      await screen.findByRole("button", {
        name: "Préremplir le formulaire avec La Peste, de Albert Camus",
      }),
    );

    expect(
      await screen.findByText("Ce livre existe déjà dans la bibliothèque."),
    ).toBeInTheDocument();
  });

  it("retire l'avertissement quand la saisie ne correspond plus", async () => {
    const user = userEvent.setup();
    renderForm([], { existingBooks: [BOOK] });

    await user.type(screen.getByLabelText("Titre"), "La Peste");
    expect(
      await screen.findByText(
        "Un livre avec le même titre existe déjà dans la bibliothèque.",
      ),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText("Titre"), " bis");

    expect(
      screen.queryByText("Un livre avec le même titre existe déjà dans la bibliothèque."),
    ).not.toBeInTheDocument();
  });

  it("liste plusieurs correspondances et en limite l'affichage à trois", async () => {
    const user = userEvent.setup();
    const others = [1, 2, 3, 4].map((index) => ({
      ...BOOK,
      id: `b${index}`,
      author: "",
      isbn: null,
    }));
    renderForm([], { existingBooks: [{ ...BOOK, id: "b0" }, ...others] });

    await user.type(screen.getByLabelText("Titre"), "La Peste");
    await user.type(screen.getByLabelText("ISBN"), "9782070368228");

    expect(
      await screen.findByText("5 livres correspondent déjà dans la bibliothèque."),
    ).toBeInTheDocument();
    expect(screen.getByText("… et 2 autres.")).toBeInTheDocument();
    expect(screen.getAllByText("même titre")).toHaveLength(2);
  });

  it("n'affiche pas d'avertissement en modification du livre", () => {
    renderForm([], { mode: "edit", book: BOOK, existingBooks: [BOOK] });

    expect(
      screen.queryByText("Ce livre existe déjà dans la bibliothèque."),
    ).not.toBeInTheDocument();
  });
});

describe("BookFormDialog — couverture automatique et emplacement", () => {
  it("récupère la couverture dès que l'ISBN saisi est valide, sans clic", async () => {
    const user = userEvent.setup();
    const harness = renderForm([]);
    await user.type(screen.getByLabelText("ISBN"), "9782070360024");

    await waitFor(() =>
      expect(harness.onRetrieveCover).toHaveBeenCalledWith("9782070360024"),
    );
    expect(
      await screen.findByText("Couverture récupérée et mise en cache."),
    ).toBeInTheDocument();
    expect(harness.onRetrieveCover).toHaveBeenCalledTimes(1);
  });

  it("ne relance pas la récupération après un retrait explicite de la couverture", async () => {
    const user = userEvent.setup();
    const harness = renderForm([]);
    await user.type(screen.getByLabelText("ISBN"), "9782070360024");
    await screen.findByText("Couverture récupérée et mise en cache.");

    await user.click(screen.getByRole("button", { name: "Retirer la couverture" }));
    await user.click(screen.getByLabelText("ISBN"));
    await user.click(screen.getByLabelText("Titre"));
    expect(harness.onRetrieveCover).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Couverture manquante")).toBeInTheDocument();
  });

  it("n'écrase pas une couverture téléversée par une récupération automatique", async () => {
    const user = userEvent.setup();
    const harness = renderForm([]);
    await user.type(screen.getByLabelText("ISBN"), "9782070360024");
    await screen.findByText("Couverture récupérée et mise en cache.");
    const image = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "couverture.png",
      { type: "image/png" },
    );
    await user.upload(screen.getByLabelText("Téléverser une couverture"), image);
    await screen.findByText("Couverture téléversée.");
    harness.onRetrieveCover.mockClear();
    await user.click(screen.getByLabelText("ISBN"));
    await user.click(screen.getByLabelText("Titre"));
    expect(harness.onRetrieveCover).not.toHaveBeenCalled();
  });

  it("propage l'emplacement choisi à la création du livre", async () => {
    const user = userEvent.setup();
    const harness = renderForm([], { locations: LOCATIONS });
    await user.type(screen.getByLabelText("Titre"), "La Peste");
    await user.selectOptions(screen.getByLabelText("Emplacement"), "loc-salon");
    await user.click(screen.getByRole("button", { name: "Ajouter le livre" }));

    await waitFor(() =>
      expect(harness.onCreate).toHaveBeenCalledWith(
        expect.objectContaining({ locationId: "loc-salon" }),
      ),
    );
  });

  it("crée le livre sans emplacement par défaut", async () => {
    const user = userEvent.setup();
    const harness = renderForm([], { locations: LOCATIONS });
    expect(screen.getByLabelText("Emplacement")).toHaveValue("");
    await user.type(screen.getByLabelText("Titre"), "La Peste");
    await user.click(screen.getByRole("button", { name: "Ajouter le livre" }));

    await waitFor(() =>
      expect(harness.onCreate).toHaveBeenCalledWith(
        expect.objectContaining({ locationId: null }),
      ),
    );
  });
});

describe("BookFormDialog — recherche des informations manquantes", () => {
  it("complète description, tags et couverture en modification sans écraser l'auteur", async () => {
    const user = userEvent.setup();
    const harness = renderForm([LA_PESTE], { mode: "edit", book: BOOK });
    const button = screen.getByRole("button", {
      name: "Rechercher les informations manquantes",
    });
    expect(button).toBeEnabled();

    await user.click(button);

    await waitFor(() => expect(harness.onSearchMetadata).toHaveBeenCalledWith("9782070368228"));
    await waitFor(() => expect(screen.getByLabelText("Description")).toHaveValue("Un roman."));
    expect(screen.getByLabelText("Auteur")).toHaveValue("Albert Camus");
    expect(screen.getByLabelText("Tags")).toHaveValue("roman");
    await waitFor(() => expect(harness.onRetrieveCover).toHaveBeenCalledWith("9782070368228"));
    expect(
      await screen.findByText(
        "Informations manquantes récupérées : description, tags, couverture.",
      ),
    ).toBeInTheDocument();
  });

  it("ne lance que la couverture quand seul ce champ manque et préserve le reste", async () => {
    const user = userEvent.setup();
    const harness = renderForm([], {
      mode: "edit",
      book: {
        ...BOOK,
        author: "Auteur saisi",
        description: "Résumé saisi.",
        tags: ["classique"],
      },
    });

    await user.click(
      screen.getByRole("button", { name: "Rechercher les informations manquantes" }),
    );

    await waitFor(() => expect(harness.onRetrieveCover).toHaveBeenCalledWith("9782070368228"));
    expect(harness.onSearchMetadata).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Auteur")).toHaveValue("Auteur saisi");
    expect(screen.getByLabelText("Description")).toHaveValue("Résumé saisi.");
    expect(screen.getByLabelText("Tags")).toHaveValue("classique");
    expect(
      await screen.findByText("Information manquante récupérée : couverture."),
    ).toBeInTheDocument();
  });

  it("utilise le titre et l'auteur sans ISBN et ne cherche pas de couverture", async () => {
    const user = userEvent.setup();
    const harness = renderForm([
      { ...LA_PESTE, isbn: null, description: null },
      { ...LA_PESTE, isbn: null, description: "Un roman." },
    ]);
    await user.type(screen.getByLabelText("Titre"), "La Peste");
    await user.type(screen.getByLabelText("Auteur"), "Albert Camus");

    await user.click(
      screen.getByRole("button", { name: "Rechercher les informations manquantes" }),
    );

    await waitFor(() =>
      expect(harness.onSearchMetadata).toHaveBeenCalledWith("La Peste Albert Camus"),
    );
    await waitFor(() => expect(screen.getByLabelText("Description")).toHaveValue("Un roman."));
    expect(screen.getByLabelText("Tags")).toHaveValue("roman");
    expect(harness.onRetrieveCover).not.toHaveBeenCalled();
  });

  it("conserve la saisie et signale l'absence de résultat", async () => {
    const user = userEvent.setup();
    const harness = renderForm([
      { ...LA_PESTE, author: "", description: null, tags: [] },
    ]);
    await user.type(screen.getByLabelText("Titre"), "La Peste");
    await user.type(screen.getByLabelText("Description"), "Résumé saisi.");

    await user.click(
      screen.getByRole("button", { name: "Rechercher les informations manquantes" }),
    );

    expect(
      await screen.findByText("Aucune information trouvée dans le catalogue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Description")).toHaveValue("Résumé saisi.");
    expect(screen.getByLabelText("Tags")).toHaveValue("");
    expect(harness.onSearchMetadata).toHaveBeenCalledWith("La Peste");
  });

  it("signale une panne du fournisseur sans effacer la description", async () => {
    const user = userEvent.setup();
    renderForm(() => Promise.reject(new Error("Service indisponible.")));
    await user.type(screen.getByLabelText("Titre"), "La Peste");
    await user.type(screen.getByLabelText("Description"), "Résumé saisi.");

    await user.click(
      screen.getByRole("button", { name: "Rechercher les informations manquantes" }),
    );

    expect(await screen.findByText("Service indisponible.")).toBeInTheDocument();
    expect(screen.getByLabelText("Description")).toHaveValue("Résumé saisi.");
  });

  it("désactive le bouton sans ISBN, titre ni auteur", async () => {
    const user = userEvent.setup();
    renderForm([LA_PESTE]);
    const button = screen.getByRole("button", {
      name: "Rechercher les informations manquantes",
    });

    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText("Auteur"), "Albert Camus");
    expect(button).toBeEnabled();
  });

  it("désactive le bouton quand tous les champs sont renseignés", () => {
    renderForm([], {
      mode: "edit",
      book: {
        ...BOOK,
        author: "Albert Camus",
        description: "Résumé saisi.",
        tags: ["roman"],
        cover: "/api/covers/isbn/9782070368228",
      },
    });

    expect(
      screen.getByRole("button", { name: "Rechercher les informations manquantes" }),
    ).toBeDisabled();
    expect(screen.getByText("Toutes les informations sont déjà renseignées.")).toBeInTheDocument();
  });

  it("préremplit le formulaire avec la notice d’un livre hors bibliothèque", () => {
    renderForm([], {
      initialMetadata: {
        ...LA_PESTE,
        title: "Les Fourmis",
        author: "Bernard Werber",
        isbn: "9782253067377",
        description: "Un roman où les fourmis ont une civilisation.",
        tags: ["roman", "science-fiction"],
        source: "Open Library",
      },
    });

    expect(screen.getByLabelText("Titre")).toHaveValue("Les Fourmis");
    expect(screen.getByLabelText("Auteur")).toHaveValue("Bernard Werber");
    expect(screen.getByLabelText("ISBN")).toHaveValue("9782253067377");
    expect(screen.getByLabelText("Tags")).toHaveValue("roman, science-fiction");
    expect(screen.getByLabelText("Description")).toHaveValue(
      "Un roman où les fourmis ont une civilisation.",
    );
    expect(
      screen.getByText(/Informations préremplies depuis Open Library/),
    ).toBeInTheDocument();
  });
});
