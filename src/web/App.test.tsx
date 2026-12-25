// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { createBook as createDomainBook, updateBook as updateDomainBook } from "../domain/library.js";
import type { Book } from "../domain/types.js";
import type { BookMetadata, CreateBookPayload, UpdateBookPayload } from "../shared/api.js";
import { App } from "./App.js";
import type { LibraryApi } from "./api.js";

afterEach(cleanup);

const TODAY = "2026-12-25";

const DUNE = createDomainBook(
  {
    id: "b1",
    title: "Dune",
    author: "Frank Herbert",
    type: "novel",
    status: "read",
    rating: 5,
    review: "Relu avec plaisir.",
    isbn: "9782266307307",
    description: "Sur Arrakis, planète désertique et source de l’Épice.",
    tags: ["science-fiction", "aventure"],
    cover: "https://exemple.test/dune.jpg",
  },
  "2024-02-14",
);

const PESTE = createDomainBook(
  {
    id: "b2",
    title: "La Peste",
    author: "Albert Camus",
    type: "novel",
    status: "to-read",
    isbn: "9782070360420",
    description: "Une épidémie à Oran.",
    tags: ["classique"],
  },
  "2025-01-08",
);

const HOBBIT = createDomainBook(
  {
    id: "b3",
    title: "Le Hobbit",
    author: "J.R.R. Tolkien",
    type: "novel",
    status: "reading",
    description: "Bilbo Sacquet part vers un trésor gardé par un dragon.",
    tags: ["fantasy"],
  },
  "2025-11-02",
);

const METADATA_1984: BookMetadata = {
  title: "1984",
  author: "George Orwell",
  isbn: "9782070368228",
  type: "novel",
  description: "Un monde surveillé par Big Brother.",
  tags: ["science-fiction", "dystopie"],
  cover: null,
};

interface FakeOptions {
  readonly searchResults?: readonly BookMetadata[];
  readonly failFirstList?: boolean;
}

interface Calls {
  creates: CreateBookPayload[];
  updates: Array<{ id: string; payload: UpdateBookPayload }>;
  deletes: string[];
  searches: string[];
}

function createFakeApi(initial: readonly Book[], options: FakeOptions = {}) {
  let books = [...initial];
  let idCounter = 0;
  let listAttempts = 0;
  const calls: Calls = { creates: [], updates: [], deletes: [], searches: [] };
  const api: LibraryApi = {
    listBooks: async () => {
      listAttempts += 1;
      if (options.failFirstList && listAttempts === 1) throw new Error("Serveur indisponible.");
      return [...books];
    },
    createBook: async (payload) => {
      calls.creates.push(payload);
      const id = `new-${++idCounter}`;
      const book = createDomainBook({ ...payload, id, type: payload.type ?? "novel" }, TODAY);
      books = [book, ...books];
      return book;
    },
    updateBook: async (id, payload) => {
      calls.updates.push({ id, payload });
      const current = books.find((book) => book.id === id);
      if (!current) throw new Error("Livre introuvable.");
      const updated = updateDomainBook(current, payload, TODAY);
      books = books.map((book) => (book.id === id ? updated : book));
      return updated;
    },
    deleteBook: async (id) => {
      calls.deletes.push(id);
      if (!books.some((book) => book.id === id)) throw new Error("Livre introuvable.");
      books = books.filter((book) => book.id !== id);
    },
    searchMetadata: async (query) => {
      calls.searches.push(query);
      return [...(options.searchResults ?? [])];
    },
  };
  return { api, calls };
}

async function openPanel(user: ReturnType<typeof userEvent.setup>, title: string, author: string) {
  await user.click(screen.getByRole("button", { name: `Ouvrir la fiche de ${title}, de ${author}` }));
  return screen.findByRole("dialog", { name: title });
}

describe("App", () => {
  it("affiche le chargement, le carnet, les compteurs et les livres", async () => {
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    let release: ((books: Book[]) => void) | null = null;
    const api: LibraryApi = {
      ...fake.api,
      listBooks: () => new Promise<Book[]>((resolve) => { release = resolve; }),
    };
    render(<App api={api} />);
    expect(screen.getByText("Chargement du carnet…")).toBeInTheDocument();
    const releaseList = release as ((books: Book[]) => void) | null;
    releaseList?.([HOBBIT, PESTE, DUNE]);

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByText("3 livres · 1 en cours · 1 lu")).toBeInTheDocument();
    const tabs = screen.getByRole("tablist", { name: "Filtrer par statut" });
    expect(within(tabs).getByRole("tab", { name: /Tous/ })).toHaveAttribute("aria-selected", "true");
    expect(within(tabs).getByRole("tab", { name: /À lire/ })).toHaveTextContent("1");
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" })).toBeInTheDocument();
  });

  it("filtre par statut et recherche dans tout le carnet", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("tab", { name: /À lire/ }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Tous/ }));
    const search = screen.getByRole("searchbox", { name: /Rechercher dans tout le carnet/ });
    await user.type(search, "épidémie");
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.getByText(/1 résultat pour/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Effacer la recherche" }));
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();

    const searchAgain = screen.getByRole("searchbox", { name: /Rechercher dans tout le carnet/ });
    await user.type(searchAgain, "fantasy");
    expect(await screen.findByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());

    await user.clear(searchAgain);
    await user.type(searchAgain, "introuvable");
    expect(await screen.findByRole("heading", { name: "Aucun livre ne correspond à votre recherche." })).toBeInTheDocument();
  });

  it("affiche l'état vide du carnet", async () => {
    const fake = createFakeApi([]);
    render(<App api={fake.api} />);
    expect(await screen.findByRole("heading", { name: "Commencez votre carnet." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ajouter un premier livre/ })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("affiche une erreur de chargement et permet de réessayer", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], { failFirstList: true });
    render(<App api={fake.api} />);
    expect(await screen.findByRole("heading", { name: "Impossible de charger le carnet." })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
  });

  it("ouvre la fiche et met à jour statut, note et avis", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const panel = await openPanel(user, "Dune", "Frank Herbert");

    expect(within(panel).getByText("Frank Herbert")).toBeInTheDocument();
    expect(within(panel).getByText("ISBN 9782266307307")).toBeInTheDocument();
    expect(within(panel).getByText("Sur Arrakis, planète désertique et source de l’Épice.")).toBeInTheDocument();
    expect(within(panel).getByText("science-fiction")).toBeInTheDocument();
    expect(within(panel).getByText("5 sur 5")).toBeInTheDocument();

    await user.click(within(panel).getByRole("radio", { name: "En cours" }));
    await waitFor(() => {
      expect(fake.calls.updates.at(-1)?.payload).toEqual({ status: "reading" });
    });
    expect(within(panel).getByText("Commencé le")).toBeInTheDocument();
    expect(within(panel).queryByText("Terminé le")).not.toBeInTheDocument();

    await user.click(within(panel).getByRole("radio", { name: "4 sur 5" }));
    expect(await within(panel).findByText("4 sur 5")).toBeInTheDocument();
    expect(fake.calls.updates.at(-1)?.payload).toEqual({ rating: 4 });

    await user.click(within(panel).getByRole("button", { name: "Effacer la note" }));
    expect(await within(panel).findByText("Non noté")).toBeInTheDocument();
    expect(fake.calls.updates.at(-1)?.payload).toEqual({ rating: null });

    const review = within(panel).getByLabelText("Mon avis");
    await user.clear(review);
    await user.type(review, "Un chef-d'œuvre.");
    await user.click(within(panel).getByRole("button", { name: "Enregistrer" }));
    expect(await within(panel).findByText("Avis enregistré.")).toBeInTheDocument();
    expect(fake.calls.updates.at(-1)?.payload).toEqual({ review: "Un chef-d'œuvre." });

    await user.click(within(panel).getByRole("button", { name: "Fermer la fiche" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Dune" })).not.toBeInTheDocument());
  });

  it("ajoute un livre manuellement avec validation", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });

    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Le titre est obligatoire.");
    expect(within(dialog).getByLabelText("Titre")).toHaveAttribute("aria-invalid", "true");
    expect(fake.calls.creates).toHaveLength(0);

    await user.type(within(dialog).getByLabelText("Titre"), "Livre manuel");
    await user.type(within(dialog).getByLabelText("Auteur"), "Autrice");
    await user.type(within(dialog).getByLabelText("Tags"), "Essai, essai, SF");
    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));

    expect(await screen.findByRole("heading", { name: "Livre manuel" })).toBeInTheDocument();
    expect(fake.calls.creates[0]).toMatchObject({
      title: "Livre manuel",
      author: "Autrice",
      tags: ["essai", "sf"],
      status: "to-read",
    });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Ajouter un livre" })).not.toBeInTheDocument());
  });

  it("ajoute un livre par recherche de métadonnées", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], { searchResults: [METADATA_1984] });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });

    await user.type(within(dialog).getByRole("searchbox", { name: "Titre, auteur ou ISBN" }), "Orwell");
    await user.click(within(dialog).getByRole("button", { name: "Rechercher" }));
    const result = await within(dialog).findByRole("button", {
      name: "Préremplir le formulaire avec 1984, de George Orwell",
    });
    await user.click(result);

    expect(within(dialog).getByLabelText("Titre")).toHaveValue("1984");
    expect(within(dialog).getByLabelText("Auteur")).toHaveValue("George Orwell");
    expect(within(dialog).getByLabelText("ISBN")).toHaveValue("9782070368228");
    expect(within(dialog).getByLabelText("Tags")).toHaveValue("science-fiction, dystopie");
    expect(within(dialog).getByLabelText("Description")).toHaveValue("Un monde surveillé par Big Brother.");
    expect(fake.calls.searches).toEqual(["Orwell"]);

    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    expect(await screen.findByRole("heading", { name: "1984" })).toBeInTheDocument();
    expect(fake.calls.creates[0]).toMatchObject({
      title: "1984",
      author: "George Orwell",
      isbn: "9782070368228",
      tags: ["science-fiction", "dystopie"],
      description: "Un monde surveillé par Big Brother.",
      cover: null,
    });
  });

  it("modifie un livre depuis la fiche", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "La Peste" });
    const panel = await openPanel(user, "La Peste", "Albert Camus");
    await user.click(within(panel).getByRole("button", { name: "Modifier" }));
    const dialog = await screen.findByRole("dialog", { name: "Modifier le livre" });

    expect(within(dialog).queryByRole("searchbox")).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("Titre")).toHaveValue("La Peste");
    await user.clear(within(dialog).getByLabelText("Titre"));
    await user.type(within(dialog).getByLabelText("Titre"), "La Peste (édition)");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => {
      expect(fake.calls.updates.at(-1)?.payload).toMatchObject({ title: "La Peste (édition)" });
    });
    await waitFor(() => {
      expect(within(panel).getByRole("heading", { name: "La Peste (édition)" })).toBeInTheDocument();
    });
    expect(within(panel).getByText("Albert Camus", { selector: "p.panel__author" })).toBeInTheDocument();
  });

  it("retire un livre après confirmation", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const panel = await openPanel(user, "Dune", "Frank Herbert");
    await user.click(within(panel).getByRole("button", { name: "Retirer de la bibliothèque" }));
    const confirm = await screen.findByRole("dialog", { name: /Retirer/ });
    await user.click(within(confirm).getByRole("button", { name: "Retirer le livre" }));

    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());
    expect(fake.calls.deletes).toEqual(["b1"]);
  });

  it("pilote les onglets au clavier et Échap ferme la fiche", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const allTab = screen.getByRole("tab", { name: /Tous/ });
    allTab.focus();
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(screen.getByRole("tab", { name: /À lire/ })).toHaveFocus());
    expect(screen.getByRole("tab", { name: /À lire/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }));
    const panel = await screen.findByRole("dialog", { name: "La Peste" });
    fireEvent(panel, new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "La Peste" })).not.toBeInTheDocument());
  });

  it("affiche les erreurs de mise à jour dans la fiche", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const panel = await openPanel(user, "Dune", "Frank Herbert");
    fake.api.updateBook = async () => {
      throw new Error("Panne serveur.");
    };

    await user.click(within(panel).getByRole("radio", { name: "En cours" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Panne serveur.");

    await user.click(within(panel).getByRole("radio", { name: "4 sur 5" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Panne serveur.");

    await user.type(within(panel).getByLabelText("Mon avis"), "Un avis");
    await user.click(within(panel).getByRole("button", { name: "Enregistrer" }));
    const status = await within(panel).findByRole("status");
    expect(status).toHaveTextContent("Panne serveur.");
    expect(status).toHaveClass("is-error");
  });

  it("garde le formulaire ouvert si l’enregistrement échoue", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([]);
    fake.api.createBook = async () => {
      throw new Error("Panne formulaire.");
    };
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    await user.type(within(dialog).getByLabelText("Titre"), "Livre");
    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    expect(await within(dialog).findByText("Panne formulaire.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Ajouter un livre" })).toBeInTheDocument();
  });

  it("affiche une erreur de recherche de métadonnées", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    fake.api.searchMetadata = async () => {
      throw new Error("Recherche indisponible.");
    };
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    await user.type(within(dialog).getByRole("searchbox", { name: "Titre, auteur ou ISBN" }), "Dune");
    await user.click(within(dialog).getByRole("button", { name: "Rechercher" }));
    expect(await within(dialog).findByText("Recherche indisponible.")).toBeInTheDocument();
  });

  it("affiche l’erreur de suppression dans la confirmation", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    fake.api.deleteBook = async () => {
      throw new Error("Suppression impossible.");
    };
    const panel = await openPanel(user, "Dune", "Frank Herbert");
    await user.click(within(panel).getByRole("button", { name: "Retirer de la bibliothèque" }));
    const confirm = await screen.findByRole("dialog", { name: /Retirer/ });
    await user.click(within(confirm).getByRole("button", { name: "Retirer le livre" }));
    expect(await within(confirm).findByRole("alert")).toHaveTextContent("Suppression impossible.");
    expect(screen.getByRole("dialog", { name: /Retirer/ })).toBeInTheDocument();
  });

  it("propose de chercher dans tous les livres quand le filtre masque les résultats", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("tab", { name: /À lire/ }));
    const search = screen.getByRole("searchbox", { name: /Rechercher dans tout le carnet/ });
    await user.type(search, "Arrakis");
    expect(await screen.findByRole("heading", { name: /Aucun résultat dans/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Chercher dans tous les livres" }));
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
  });
});
