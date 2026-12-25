import { useCallback, useEffect, useMemo, useState } from "react";
import { matchesSearch, readingSummary } from "../domain/library.js";
import type { Book, Rating, ReadingStatus } from "../domain/types.js";
import type { BookMetadata, CreateBookPayload, UpdateBookPayload } from "../shared/api.js";
import { libraryApi, type LibraryApi } from "./api.js";
import { BookCard } from "./components/BookCard.js";
import { BookFormDialog } from "./components/BookFormDialog.js";
import { BookPanel } from "./components/BookPanel.js";
import { ConfirmDialog } from "./components/ConfirmDialog.js";
import { EmptyState } from "./components/EmptyState.js";
import { LibraryToolbar } from "./components/LibraryToolbar.js";
import { FILTERS, type FilterKey } from "./filters.js";
import { plural, quote, toErrorMessage } from "./format.js";
import { Icon, IconSprite } from "./icons.js";

interface AppProps {
  readonly api?: LibraryApi;
}

type LoadState = "loading" | "ready" | "error";
type FormState = { readonly mode: "add" } | { readonly mode: "edit"; readonly bookId: string };

interface ToastState {
  readonly id: number;
  readonly message: string;
  readonly error: boolean;
}

const BOOKS_EMPTY_MESSAGE = "Votre carnet est vide.";

export function App({ api = libraryApi }: AppProps) {
  const [books, setBooks] = useState<Book[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");
  const [panelBookId, setPanelBookId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState | null>(null);
  const [deleteBookId, setDeleteBookId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [resultsMessage, setResultsMessage] = useState("");

  const loadBooks = useCallback(async (): Promise<void> => {
    setLoadState("loading");
    setLoadError("");
    try {
      const loaded = await api.listBooks();
      setBooks(loaded);
      setLoadState("ready");
    } catch (error) {
      setLoadError(toErrorMessage(error, "Impossible de charger le carnet."));
      setLoadState("error");
    }
  }, [api]);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  const notify = useCallback((message: string, error = false): void => {
    setToast({ id: Date.now(), message, error });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const selectedBook = useMemo(
    () => (panelBookId ? books.find((book) => book.id === panelBookId) ?? null : null),
    [books, panelBookId],
  );
  const editingBook = useMemo(
    () =>
      formState?.mode === "edit" ? books.find((book) => book.id === formState.bookId) ?? null : null,
    [books, formState],
  );
  const deletingBook = useMemo(
    () => (deleteBookId ? books.find((book) => book.id === deleteBookId) ?? null : null),
    [books, deleteBookId],
  );

  const summary = useMemo(() => readingSummary(books), [books]);
  const counts: Record<FilterKey, number> = {
    all: summary.total,
    "to-read": summary.toRead,
    reading: summary.reading,
    read: summary.read,
  };

  const searchActive = /[\p{L}\p{N}]/u.test(query);
  const visibleBooks = useMemo(
    () =>
      books.filter(
        (book) => (activeFilter === "all" || book.status === activeFilter) && matchesSearch(book, query),
      ),
    [books, activeFilter, query],
  );
  const searchElsewhereCount = useMemo(
    () =>
      searchActive && activeFilter !== "all"
        ? books.filter((book) => book.status !== activeFilter && matchesSearch(book, query)).length
        : 0,
    [books, activeFilter, query, searchActive],
  );

  useEffect(() => {
    if (loadState === "ready" && books.length === 0) {
      setActiveFilter("all");
      setQuery("");
    }
  }, [books.length, loadState]);

  useEffect(() => {
    if (formState?.mode === "edit" && !editingBook) setFormState(null);
  }, [editingBook, formState]);

  useEffect(() => {
    if (loadState !== "ready") {
      setResultsMessage("");
      return;
    }
    const timer = window.setTimeout(() => {
      if (books.length === 0) {
        setResultsMessage(BOOKS_EMPTY_MESSAGE);
        return;
      }
      if (searchActive) {
        setResultsMessage(
          visibleBooks.length === 0
            ? "Aucun résultat."
            : `${plural(visibleBooks.length, "résultat", "résultats")} pour ${quote(query.trim())}.`,
        );
        return;
      }
      if (activeFilter === "all") {
        setResultsMessage(`${plural(visibleBooks.length, "livre", "livres")} dans votre carnet.`);
      } else if (visibleBooks.length === 0) {
        setResultsMessage(FILTERS[activeFilter].emptyTitle ?? "Aucun livre.");
      } else {
        const suffix = activeFilter === "to-read" ? "à lire" : activeFilter === "reading" ? "en cours" : "lus";
        setResultsMessage(`${plural(visibleBooks.length, "livre", "livres")} ${suffix}.`);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [activeFilter, books.length, loadState, query, searchActive, visibleBooks.length]);

  const anyDialogOpen = selectedBook !== null || formState !== null || deletingBook !== null;
  useEffect(() => {
    document.documentElement.classList.toggle("has-dialog", anyDialogOpen);
    return () => document.documentElement.classList.remove("has-dialog");
  }, [anyDialogOpen]);

  const ensureBookVisible = useCallback((book: Book): void => {
    setActiveFilter((current) => (current === "all" || current === book.status ? current : book.status));
    setQuery((current) => (current.trim() === "" || matchesSearch(book, current) ? current : ""));
  }, []);

  async function handleCreate(payload: CreateBookPayload): Promise<void> {
    const created = await api.createBook(payload);
    setBooks((current) => [created, ...current]);
    ensureBookVisible(created);
    notify(`${quote(created.title)} a été ajouté à votre carnet.`);
  }

  async function handleUpdateFromForm(id: string, payload: UpdateBookPayload): Promise<void> {
    const updated = await api.updateBook(id, payload);
    setBooks((current) => current.map((book) => (book.id === updated.id ? updated : book)));
  }

  async function updateFromPanel(
    id: string,
    patch: { status?: ReadingStatus; rating?: Rating | null; review?: string },
  ): Promise<Book> {
    const updated = await api.updateBook(id, patch);
    setBooks((current) => current.map((book) => (book.id === updated.id ? updated : book)));
    return updated;
  }

  async function handleDelete(): Promise<void> {
    if (!deleteBookId) return;
    const target = books.find((book) => book.id === deleteBookId) ?? null;
    await api.deleteBook(deleteBookId);
    setBooks((current) => current.filter((book) => book.id !== deleteBookId));
    if (panelBookId === deleteBookId) setPanelBookId(null);
    setDeleteBookId(null);
    notify(`${quote(target?.title ?? "Le livre")} a été retiré de votre carnet.`);
  }

  const displaySummary = summary.total === 0
    ? "Aucun livre pour l’instant."
    : `${plural(summary.total, "livre", "livres")} · ${summary.reading} en cours · ${plural(summary.read, "lu", "lus")}`;

  function clearSearchAndFocus(): void {
    setQuery("");
    window.setTimeout(() => document.getElementById("search-input")?.focus(), 0);
  }

  return (
    <>
      <a className="skip-link" href="#main">Aller au contenu</a>
      <IconSprite />
      <header className="site-header">
        <div className="wrap site-header__inner">
          <div className="brand">
            <span className="brand__name">Mediatech</span>
            <span className="brand__sub">Carnet de lecture</span>
          </div>
          <button
            className="btn btn--primary"
            type="button"
            onClick={() => setFormState({ mode: "add" })}
            disabled={loadState !== "ready"}
          >
            <Icon name="i-plus" />
            <span>Ajouter un livre</span>
          </button>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <div className="wrap">
          <div className="masthead">
            <h1 className="page-title" id="page-title">Mes livres</h1>
            {loadState === "ready" ? <p className="summary">{displaySummary}</p> : null}
          </div>

          <section className="library" aria-labelledby="page-title">
            {loadState === "loading" ? (
              <div className="empty app-state" role="status" aria-live="polite">
                <p className="empty__text">Chargement du carnet…</p>
              </div>
            ) : null}

            {loadState === "error" ? (
              <EmptyState
                icon="i-alert"
                title="Impossible de charger le carnet."
                text={loadError}
                actions={
                  <button className="btn btn--primary" type="button" onClick={() => void loadBooks()}>
                    Réessayer
                  </button>
                }
              />
            ) : null}

            {loadState === "ready" && books.length === 0 ? (
              <EmptyState
                icon="i-book"
                variant="library"
                title="Commencez votre carnet."
                text="Ajoutez un premier livre : il apparaîtra ici avec son statut, sa note et vos impressions."
                actions={
                  <button className="btn btn--primary" type="button" onClick={() => setFormState({ mode: "add" })}>
                    <Icon name="i-plus" />
                    <span>Ajouter un premier livre</span>
                  </button>
                }
              />
            ) : null}

            {loadState === "ready" && books.length > 0 ? (
              <>
                <LibraryToolbar
                  counts={counts}
                  activeFilter={activeFilter}
                  query={query}
                  onFilterChange={setActiveFilter}
                  onQueryChange={setQuery}
                />
                {searchActive && visibleBooks.length > 0 ? (
                  <p className="results-line">
                    {plural(visibleBooks.length, "résultat", "résultats")} pour {quote(query.trim())}
                  </p>
                ) : null}
                <div
                  className="library-panel"
                  id="library-panel"
                  role="tabpanel"
                  aria-labelledby={`tab-${activeFilter}`}
                >
                  <p
                    className="sr-only"
                    id="results-status"
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    {resultsMessage}
                  </p>

                  {visibleBooks.length > 0 ? (
                    <ul className="books" id="books" role="list">
                      {visibleBooks.map((book) => (
                        <BookCard key={book.id} book={book} onOpen={setPanelBookId} />
                      ))}
                    </ul>
                  ) : searchActive ? (
                    searchElsewhereCount > 0 ? (
                      <EmptyState
                        icon="i-search"
                        title={`Aucun résultat dans ${quote(FILTERS[activeFilter].tabLabel)}.`}
                        text={`${plural(searchElsewhereCount, "livre", "livres")} ${searchElsewhereCount > 1 ? "correspondent" : "correspond"} à votre recherche dans d’autres filtres du carnet.`}
                        actions={
                          <>
                            <button
                              className="btn btn--primary"
                              type="button"
                              onClick={() => setActiveFilter("all")}
                            >
                              Chercher dans tous les livres
                            </button>
                            <button
                              className="btn btn--secondary"
                              type="button"
                              onClick={clearSearchAndFocus}
                            >
                              Effacer la recherche
                            </button>
                          </>
                        }
                      />
                    ) : (
                      <EmptyState
                        icon="i-search"
                        title="Aucun livre ne correspond à votre recherche."
                        text={`Votre recherche ${quote(query.trim())} ne correspond à aucun titre, auteur, ISBN, tag ou description. Vérifiez l’orthographe ou essayez un autre mot.`}
                        actions={
                          <>
                            <button
                              className="btn btn--primary"
                              type="button"
                              onClick={clearSearchAndFocus}
                            >
                              Effacer la recherche
                            </button>
                            <button
                              className="btn btn--secondary"
                              type="button"
                              onClick={() => setFormState({ mode: "add" })}
                            >
                              <Icon name="i-plus" />
                              <span>Ajouter un livre</span>
                            </button>
                          </>
                        }
                      />
                    )
                  ) : (
                    <EmptyState
                      icon={FILTERS[activeFilter].emptyIcon ?? "i-book"}
                      title={FILTERS[activeFilter].emptyTitle ?? "Aucun livre."}
                      text={FILTERS[activeFilter].emptyText ?? ""}
                      actions={
                        <>
                          <button
                            className="btn btn--primary"
                            type="button"
                            onClick={() => setFormState({ mode: "add" })}
                          >
                            <Icon name="i-plus" />
                            <span>Ajouter un livre</span>
                          </button>
                          <button
                            className="btn btn--secondary"
                            type="button"
                            onClick={() => setActiveFilter("all")}
                          >
                            Voir tous les livres
                          </button>
                        </>
                      }
                    />
                  )}
                </div>
              </>
            ) : null}
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <div className="wrap site-footer__inner">
          <p>Carnet de lecture personnel.</p>
        </div>
      </footer>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {toast?.message ?? ""}
      </div>
      <div
        className={`toast${toast ? " is-visible" : ""}${toast?.error ? " toast--error" : ""}`}
        aria-hidden="true"
      >
        {toast?.message ?? ""}
      </div>

      <BookPanel
        book={selectedBook}
        onClose={() => setPanelBookId(null)}
        onEdit={(book) => setFormState({ mode: "edit", bookId: book.id })}
        onRemove={(book) => setDeleteBookId(book.id)}
        onUpdateStatus={(id, status) => updateFromPanel(id, { status })}
        onUpdateRating={(id, rating) => updateFromPanel(id, { rating })}
        onUpdateReview={(id, review) => updateFromPanel(id, { review })}
      />

      <BookFormDialog
        open={formState !== null}
        mode={formState?.mode ?? "add"}
        book={editingBook}
        onClose={() => setFormState(null)}
        onCreate={handleCreate}
        onUpdate={handleUpdateFromForm}
        onSearchMetadata={(searchQuery: string): Promise<BookMetadata[]> => api.searchMetadata(searchQuery)}
      />

      <ConfirmDialog
        open={deletingBook !== null}
        title={`Retirer ${quote(deletingBook?.title ?? "ce livre")} ?`}
        body="Le livre et ses notes seront définitivement supprimés."
        confirmLabel="Retirer le livre"
        danger
        onConfirm={handleDelete}
        onClose={() => setDeleteBookId(null)}
      />
    </>
  );
}
