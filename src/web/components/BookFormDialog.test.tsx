// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import type {
  AssistantVisionResponse,
  BookMetadata,
  CoverResponse,
  CreateBookPayload,
  LibrarySummary,
} from "../../shared/api.js";
import { MAX_COVER_BYTES } from "../../shared/covers.js";
import type { Book, Location } from "../../domain/types.js";
import type { IsbnScanOptions, IsbnScanSession } from "../isbn-scan.js";
import type { BookFormDraft } from "../book-form-session.js";
import { BookFormDialog } from "./BookFormDialog.js";

afterEach(cleanup);

function selectedTags(): string[] {
  return Array.from(document.querySelectorAll(".tag-chip .tag__text")).map(
    (element) => element.textContent ?? "",
  );
}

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
  readonly onCreate: Mock<(libraryId: string, payload: CreateBookPayload) => Promise<void>>;
  readonly onRetrieveCover: Mock<(isbn: string) => Promise<CoverResponse>>;
  readonly onUploadCover: Mock<(libraryId: string, image: File) => Promise<CoverResponse>>;
  readonly onExtractDescription: Mock<(image: File) => Promise<AssistantVisionResponse>>;
  readonly onDraftChange: Mock<(draft: BookFormDraft) => void>;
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
    readonly libraries?: readonly LibrarySummary[];
    readonly defaultLibraryId?: string | null;
    readonly existingBooks?: readonly Book[];
    readonly initialMetadata?: BookMetadata | null;
    readonly initialDraft?: BookFormDraft | null;
    readonly onDraftChange?: (draft: BookFormDraft) => void;
    readonly onCreate?: (libraryId: string, payload: CreateBookPayload) => Promise<void>;
    readonly prepareCover?: (image: File) => Promise<File>;
    readonly descriptionPhotoAvailable?: boolean;
    readonly onExtractDescription?: (image: File) => Promise<AssistantVisionResponse>;
    readonly prepareDescription?: (image: File) => Promise<File>;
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
    onCreate: vi.fn<(libraryId: string, payload: CreateBookPayload) => Promise<void>>(
      options.onCreate ?? (async () => undefined),
    ),
    onRetrieveCover: vi.fn<(isbn: string) => Promise<CoverResponse>>(
      options.onRetrieveCover ??
        (async (isbn) => ({ cover: `/api/covers/isbn/${isbn}` })),
    ),
    onUploadCover: vi.fn<(libraryId: string, image: File) => Promise<CoverResponse>>(
      async () => ({ cover: "/api/covers/uploads/x" }),
    ),
    onExtractDescription: vi.fn<(image: File) => Promise<AssistantVisionResponse>>(
      options.onExtractDescription ??
        (async () => ({ text: "Un résumé lu sur la photo." })),
    ),
    onDraftChange: vi.fn<(draft: BookFormDraft) => void>(
      options.onDraftChange ?? (() => undefined),
    ),
    onClose: vi.fn<() => void>(),
  };
  render(
    <BookFormDialog
      open
      mode={options.mode ?? "add"}
      book={options.book ?? null}
      initialMetadata={options.initialMetadata ?? null}
      initialDraft={options.initialDraft ?? null}
      onDraftChange={harness.onDraftChange}
      existingBooks={options.existingBooks ?? []}
      libraries={
        options.libraries ?? [
          {
            id: "l1",
            ownerId: "u1",
            name: "Mon carnet",
            createdAt: "2026-12-26T10:00:00.000Z",
            role: "owner",
            ownerName: "Alex",
            isDefault: true,
          },
        ]
      }
      defaultLibraryId={options.defaultLibraryId ?? "l1"}
      locations={options.locations ?? []}
      onClose={harness.onClose}
      onCreate={harness.onCreate}
      onUpdate={vi.fn(async () => undefined)}
      onSearchMetadata={harness.onSearchMetadata}
      onRetrieveCover={harness.onRetrieveCover}
      onUploadCover={harness.onUploadCover}
      descriptionPhotoAvailable={options.descriptionPhotoAvailable ?? false}
      onExtractDescription={harness.onExtractDescription}
      prepareDescription={options.prepareDescription ?? (async (image: File) => image)}
      prepareCover={options.prepareCover}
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

const LIBRARIES: readonly LibrarySummary[] = [
  {
    id: "l1",
    ownerId: "u1",
    name: "Mon carnet",
    createdAt: "2026-12-26T10:00:00.000Z",
    role: "owner",
    ownerName: "Alex",
    isDefault: true,
  },
  {
    id: "l2",
    ownerId: "u1",
    name: "BD",
    createdAt: "2026-12-26T10:00:00.000Z",
    role: "owner",
    ownerName: "Alex",
    isDefault: false,
  },
];

const BD_LOCATION: Location = {
  id: "loc-cartons",
  libraryId: "l2",
  parentId: null,
  level: "building",
  name: "Cartons",
  createdAt: "2026-12-26T10:00:00.000Z",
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

describe("BookFormDialog — focus initial", () => {
  it("place le focus initial sur le bouton de scan ISBN à l'ajout pour ne pas ouvrir le clavier", () => {
    renderForm([]);

    expect(
      screen.getByRole("button", { name: /Scanner l’ISBN avec la caméra/ }),
    ).toHaveFocus();
    expect(screen.getByLabelText("Titre")).not.toHaveFocus();
  });

  it("conserve le focus initial sur le champ Titre en modification", () => {
    renderForm([], { mode: "edit", book: BOOK });

    expect(screen.getByLabelText("Titre")).toHaveFocus();
  });
});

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
    expect(selectedTags()).toEqual(["roman"]);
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
        "l1",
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
        "l1",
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
    expect(selectedTags()).toEqual(["roman"]);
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
    expect(selectedTags()).toEqual(["classique"]);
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
    expect(selectedTags()).toEqual(["roman"]);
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
    expect(selectedTags()).toEqual([]);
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

  it("masque le bouton quand tous les champs sont renseignés", () => {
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
      screen.queryByRole("button", { name: "Rechercher les informations manquantes" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Toutes les informations sont déjà renseignées."),
    ).not.toBeInTheDocument();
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
    expect(selectedTags()).toEqual(["roman", "science-fiction"]);
    expect(screen.getByLabelText("Description")).toHaveValue(
      "Un roman où les fourmis ont une civilisation.",
    );
    expect(
      screen.getByText(/Informations préremplies depuis Open Library/),
    ).toBeInTheDocument();
  });
});

describe("BookFormDialog — suggestions et tags", () => {
  const EXISTING: readonly Book[] = [
    {
      ...BOOK,
      id: "existing-1",
      title: "Dune",
      author: "Frank Herbert",
      isbn: "9782266307307",
      tags: ["classique", "science-fiction"],
    },
    {
      ...BOOK,
      id: "existing-2",
      title: "Les Fourmis",
      author: "Bernard Werber",
      isbn: "9782253067377",
      tags: ["classique"],
    },
  ];

  it("propose les titres, auteurs et ISBN existants pendant la saisie", async () => {
    const user = userEvent.setup();
    renderForm([], { existingBooks: EXISTING });

    const title = screen.getByLabelText("Titre");
    await user.type(title, "du");
    await user.click(await screen.findByRole("option", { name: "Dune" }));
    expect(title).toHaveValue("Dune");

    const author = screen.getByLabelText("Auteur");
    await user.type(author, "herb");
    await user.click(await screen.findByRole("option", { name: "Frank Herbert" }));
    expect(author).toHaveValue("Frank Herbert");

    const isbn = screen.getByLabelText("ISBN");
    await user.type(isbn, "978226");
    await user.click(await screen.findByRole("option", { name: "9782266307307" }));
    expect(isbn).toHaveValue("9782266307307");
  });

  it("choisit un tag existant, en crée un nouveau et permet de le retirer", async () => {
    const user = userEvent.setup();
    renderForm([], { existingBooks: EXISTING });
    const input = screen.getByLabelText("Tags");

    await user.click(input);
    expect(await screen.findByRole("option", { name: "classique" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "science-fiction" })).toBeInTheDocument();

    await user.type(input, "sci");
    await user.click(await screen.findByRole("option", { name: "science-fiction" }));
    expect(selectedTags()).toEqual(["science-fiction"]);

    await user.type(input, "polar");
    expect(
      await screen.findByRole("option", { name: "Ajouter « polar »" }),
    ).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(selectedTags()).toEqual(["science-fiction", "polar"]);

    await user.click(screen.getByRole("button", { name: "Retirer le tag science-fiction" }));
    expect(selectedTags()).toEqual(["polar"]);
  });

  it("navigue dans les suggestions au clavier", async () => {
    const user = userEvent.setup();
    renderForm([], { existingBooks: EXISTING });
    const title = screen.getByLabelText("Titre");
    await user.type(title, "e");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    expect(title).toHaveValue("Dune");
  });
});

describe("BookFormDialog — couverture téléversée", () => {
  it("propose de prendre une photo avec la caméra arrière", async () => {
    const user = userEvent.setup();
    const harness = renderForm([]);
    const camera = screen.getByLabelText("Prendre une photo");
    expect(camera).toHaveAttribute("capture", "environment");
    const image = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "photo.png",
      { type: "image/png" },
    );

    await user.upload(camera, image);
    expect(await screen.findByText("Couverture téléversée.")).toBeInTheDocument();
    expect(harness.onUploadCover).toHaveBeenCalledWith("l1", image);
  });

  it("transmet une image redimensionnée quand le fichier dépasse 2 Mo", async () => {
    const user = userEvent.setup();
    const prepared = new File([new Uint8Array([1, 2, 3])], "grande.jpg", {
      type: "image/jpeg",
    });
    const prepareCover = vi.fn(async () => prepared);
    const harness = renderForm([], { prepareCover });
    const image = new File(
      [new Uint8Array(MAX_COVER_BYTES + 1)],
      "grande.png",
      { type: "image/png" },
    );

    await user.upload(screen.getByLabelText("Téléverser une couverture"), image);
    expect(await screen.findByText("Couverture téléversée.")).toBeInTheDocument();
    expect(prepareCover).toHaveBeenCalledWith(image);
    expect(harness.onUploadCover).toHaveBeenCalledWith("l1", prepared);
  });

  it("signale un échec de préparation de l'image", async () => {
    const user = userEvent.setup();
    renderForm([], {
      prepareCover: async () => {
        throw new Error("Impossible de redimensionner l'image.");
      },
    });
    const image = new File([new Uint8Array(MAX_COVER_BYTES + 1)], "grande.png", {
      type: "image/png",
    });
    await user.upload(screen.getByLabelText("Téléverser une couverture"), image);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Impossible de redimensionner l'image.",
    );
  });
});

describe("BookFormDialog — brouillon et verrouillage", () => {
  it("restaure le brouillon d'une saisie interrompue", () => {
    renderForm([], {
      locations: LOCATIONS,
      initialDraft: {
        title: "Le Hobbit",
        author: "J. R. R. Tolkien",
        isbn: "9782253067377",
        status: "reading",
        tags: ["roman", "classique"],
        description: "Un voyage inattendu.",
        cover: "/api/covers/isbn/9782253067377",
        locationId: "loc-salon",
        coverTouched: true,
      },
    });

    expect(screen.getByLabelText("Titre")).toHaveValue("Le Hobbit");
    expect(screen.getByLabelText("Auteur")).toHaveValue("J. R. R. Tolkien");
    expect(screen.getByLabelText("ISBN")).toHaveValue("9782253067377");
    expect(screen.getByLabelText("Description")).toHaveValue("Un voyage inattendu.");
    expect(selectedTags()).toEqual(["roman", "classique"]);
    expect(screen.getByLabelText("Emplacement")).toHaveValue("loc-salon");
    expect(screen.getByRole("radio", { name: "En cours" })).toBeChecked();
  });

  it("signale chaque modification du brouillon au parent", async () => {
    const user = userEvent.setup();
    const harness = renderForm([], { locations: LOCATIONS });
    await waitFor(() => expect(harness.onDraftChange).toHaveBeenCalled());
    harness.onDraftChange.mockClear();

    await user.type(screen.getByLabelText("Titre"), "Dune");
    await waitFor(() =>
      expect(harness.onDraftChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: "Dune" }),
      ),
    );

    await user.selectOptions(screen.getByLabelText("Emplacement"), "loc-maison");
    await waitFor(() =>
      expect(harness.onDraftChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          title: "Dune",
          locationId: "loc-maison",
          libraryId: "l1",
        }),
      ),
    );
  });

  it("ne se ferme pas par Échap ou le retour arrière", async () => {
    const harness = renderForm([]);
    const dialog = screen.getByRole("dialog", { name: "Ajouter un livre" });
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);

    expect(cancel.defaultPrevented).toBe(true);
    expect(harness.onClose).not.toHaveBeenCalled();
    expect(dialog).toBeInTheDocument();
  });

  it("désactive les boutons de fermeture pendant l'enregistrement", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    const save = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const harness = renderForm([], { onCreate: () => save });
    await user.type(screen.getByLabelText("Titre"), "Dune");
    await user.click(screen.getByRole("button", { name: "Ajouter le livre" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Fermer" })).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Annuler" })).toBeDisabled();
    finish();
    await waitFor(() => expect(harness.onClose).toHaveBeenCalledTimes(1));
  });

  it("nettoie les métadonnées du ISBN précédent avant un nouveau scan", async () => {
    const user = userEvent.setup();
    let results: BookMetadata[] = [LA_PESTE];
    const harness = renderForm(
      () => Promise.resolve(results),
      { locations: LOCATIONS },
    );
    await openScanner(harness);
    harness.options?.onDetected("9782070368228");
    await waitFor(() => expect(screen.getByLabelText("Titre")).toHaveValue("La Peste"));

    await user.click(screen.getByRole("radio", { name: "En cours" }));
    await user.selectOptions(screen.getByLabelText("Emplacement"), "loc-maison");
    results = [];
    await user.click(
      screen.getByRole("button", { name: "Scanner l’ISBN avec la caméra" }),
    );
    await waitFor(() => expect(harness.startScan).toHaveBeenCalledTimes(2));
    harness.options?.onDetected("9782070360024");

    expect(
      await screen.findByText(
        "Aucun livre trouvé pour cet ISBN. Complétez la fiche manuellement.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("ISBN")).toHaveValue("9782070360024");
    expect(screen.getByLabelText("Titre")).toHaveValue("");
    expect(screen.getByLabelText("Auteur")).toHaveValue("");
    expect(screen.getByLabelText("Description")).toHaveValue("");
    expect(selectedTags()).toEqual([]);
    expect(screen.getByRole("radio", { name: "En cours" })).toBeChecked();
    expect(screen.getByLabelText("Emplacement")).toHaveValue("loc-maison");
  });
});

describe("BookFormDialog — bibliothèque de destination", () => {
  const BD_BOOK: Book = { ...BOOK, id: "b2", libraryId: "l2", title: "Le Hobbit" };

  it("limite les emplacements, suggestions de titre/auteur/ISBN et doublons à la bibliothèque choisie", async () => {
    const user = userEvent.setup();
    const harness = renderForm([], {
      libraries: LIBRARIES,
      defaultLibraryId: "l1",
      locations: [...LOCATIONS, BD_LOCATION],
      existingBooks: [BOOK, BD_BOOK],
    });
    const library = screen.getByLabelText("Bibliothèque");
    expect(library).toHaveValue("l1");
    expect(screen.getByRole("option", { name: "BD" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Cartons" })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Emplacement"), "loc-salon");
    await user.type(screen.getByLabelText("Titre"), "Le Hobbit");
    expect(
      screen.queryByText("Un livre avec le même titre existe déjà dans la bibliothèque."),
    ).not.toBeInTheDocument();

    await user.selectOptions(library, "l2");
    expect(screen.getByLabelText("Emplacement")).toHaveValue("");
    expect(screen.queryByRole("option", { name: "Maison" })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Cartons" })).toBeInTheDocument();
    expect(
      await screen.findByText("Un livre avec le même titre existe déjà dans la bibliothèque."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ajouter le livre" }));
    await waitFor(() =>
      expect(harness.onCreate).toHaveBeenCalledWith(
        "l2",
        expect.objectContaining({ title: "Le Hobbit", locationId: null }),
      ),
    );
  });

  it("propose les tags de toutes les bibliothèques accessibles, quel que soit le choix de destination", async () => {
    const user = userEvent.setup();
    const destination: Book = {
      ...BOOK,
      id: "b1",
      libraryId: "l1",
      title: "La Peste",
      author: "Albert Camus",
      tags: ["classique"],
    };
    const otherLibrary: Book = {
      ...BOOK,
      id: "b2",
      libraryId: "l2",
      title: "Le Hobbit",
      author: "J.R.R. Tolkien",
      tags: ["fantasy"],
    };
    renderForm([], {
      libraries: LIBRARIES,
      defaultLibraryId: "l1",
      existingBooks: [destination, otherLibrary],
    });

    await user.click(screen.getByLabelText("Tags"));
    expect(await screen.findByRole("option", { name: "fantasy" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "classique" })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.selectOptions(screen.getByLabelText("Bibliothèque"), "l2");
    await user.click(screen.getByLabelText("Tags"));
    expect(await screen.findByRole("option", { name: "classique" })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.type(screen.getByLabelText("Titre"), "La Peste");
    expect(screen.queryByRole("option", { name: "La Peste" })).not.toBeInTheDocument();
  });

  it("ne permet pas de changer la bibliothèque d'un livre existant", () => {
    renderForm([], {
      mode: "edit",
      book: BOOK,
      libraries: LIBRARIES,
      locations: LOCATIONS,
    });
    expect(screen.getByLabelText("Bibliothèque")).toHaveValue("l1");
    expect(screen.getByLabelText("Bibliothèque")).toBeDisabled();
  });
});

describe("BookFormDialog — photo de description", () => {
  const photo = new File([new Uint8Array([1, 2, 3])], "photo.jpg", { type: "image/jpeg" });

  it("n'affiche l'action de photo que si le modèle de vision est configuré", () => {
    renderForm([], { descriptionPhotoAvailable: false });
    expect(screen.queryByLabelText("Photographier la description")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Choisir une photo")).not.toBeInTheDocument();
  });

  it("prépare la photo, lit le texte et remplit la description", async () => {
    const user = userEvent.setup();
    const prepared = new File([new Uint8Array([9])], "description.jpg", {
      type: "image/jpeg",
    });
    const prepareDescription = vi.fn(async () => prepared);
    const harness = renderForm([], {
      descriptionPhotoAvailable: true,
      prepareDescription,
      onExtractDescription: async () => ({ text: "  Un résumé lu sur la photo.  " }),
    });

    await user.upload(screen.getByLabelText("Photographier la description"), photo);

    await waitFor(() =>
      expect(screen.getByLabelText("Description")).toHaveValue("Un résumé lu sur la photo."),
    );
    expect(prepareDescription).toHaveBeenCalledWith(photo);
    expect(harness.onExtractDescription).toHaveBeenCalledWith(prepared);
    expect(
      screen.getByText("Description remplacée par la lecture de la photo. Relisez et corrigez si besoin."),
    ).toBeInTheDocument();
  });

  it("remplace une description existante et permet de la rétablir", async () => {
    const user = userEvent.setup();
    renderForm([], {
      mode: "edit",
      book: { ...BOOK, description: "Ancienne description." },
      descriptionPhotoAvailable: true,
      onExtractDescription: async () => ({ text: "Nouvelle description." }),
    });

    await user.upload(screen.getByLabelText("Photographier la description"), photo);
    await waitFor(() =>
      expect(screen.getByLabelText("Description")).toHaveValue("Nouvelle description."),
    );

    await user.click(screen.getByRole("button", { name: "Rétablir la description précédente" }));
    expect(screen.getByLabelText("Description")).toHaveValue("Ancienne description.");
    expect(
      screen.queryByRole("button", { name: "Rétablir la description précédente" }),
    ).not.toBeInTheDocument();
  });

  it("signale une photo sans texte lisible sans modifier la description", async () => {
    const user = userEvent.setup();
    renderForm([], {
      mode: "edit",
      book: { ...BOOK, description: "Conservée." },
      descriptionPhotoAvailable: true,
      onExtractDescription: async () => ({ text: "   " }),
    });

    await user.upload(screen.getByLabelText("Photographier la description"), photo);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Aucun texte lisible"),
    );
    expect(screen.getByLabelText("Description")).toHaveValue("Conservée.");
    expect(
      screen.queryByRole("button", { name: "Rétablir la description précédente" }),
    ).not.toBeInTheDocument();
  });

  it("signale une panne de lecture sans modifier la description", async () => {
    const user = userEvent.setup();
    renderForm([], {
      mode: "edit",
      book: { ...BOOK, description: "Conservée." },
      descriptionPhotoAvailable: true,
      onExtractDescription: async () => {
        throw new Error("La lecture de la photo a échoué.");
      },
    });

    await user.upload(screen.getByLabelText("Photographier la description"), photo);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("La lecture de la photo a échoué."),
    );
    expect(screen.getByLabelText("Description")).toHaveValue("Conservée.");
  });

  it("signale une image refusée sans envoyer la photo", async () => {
    const user = userEvent.setup();
    const harness = renderForm([], {
      descriptionPhotoAvailable: true,
      prepareDescription: async () => {
        throw new Error("Format d'image non pris en charge.");
      },
    });

    await user.upload(screen.getByLabelText("Choisir une photo"), photo);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Format d'image non pris en charge."),
    );
    expect(harness.onExtractDescription).not.toHaveBeenCalled();
  });

  it("désactive la description et les actions pendant la lecture", async () => {
    const user = userEvent.setup();
    let release: (response: AssistantVisionResponse) => void = () => {};
    renderForm([], {
      descriptionPhotoAvailable: true,
      onExtractDescription: () =>
        new Promise<AssistantVisionResponse>((resolve) => {
          release = resolve;
        }),
    });

    await user.upload(screen.getByLabelText("Photographier la description"), photo);

    await waitFor(() => expect(screen.getByLabelText("Description")).toBeDisabled());
    expect(screen.getByLabelText("Photographier la description")).toBeDisabled();
    release({ text: "Résumé." });
    await waitFor(() => expect(screen.getByLabelText("Description")).toHaveValue("Résumé."));
    expect(screen.getByLabelText("Description")).not.toBeDisabled();
  });
});
