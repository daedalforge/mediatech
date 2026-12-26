import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { matchesSearch, readingSummary } from "../domain/library.js";
import type { Book, Rating, ReadingStatus, User } from "../domain/types.js";
import type {
  BookMetadata,
  CreateBookPayload,
  InvitationForUser,
  LibrarySummary,
  UpdateBookPayload,
} from "../shared/api.js";
import { libraryApi, type LibraryApi } from "./api.js";
import { BookCard } from "./components/BookCard.js";
import { BookFormDialog } from "./components/BookFormDialog.js";
import { BookPanel } from "./components/BookPanel.js";
import { ConfirmDialog } from "./components/ConfirmDialog.js";
import { EmptyState } from "./components/EmptyState.js";
import { InvitationsPanel } from "./components/InvitationsPanel.js";
import { LibraryBar } from "./components/LibraryBar.js";
import { LibraryFormDialog } from "./components/LibraryFormDialog.js";
import { ShareLibraryDialog } from "./components/ShareLibraryDialog.js";
import { LibraryToolbar } from "./components/LibraryToolbar.js";
import { FILTERS, type FilterKey } from "./filters.js";
import { monogram, plural, quote, toErrorMessage } from "./format.js";
import { Icon } from "./icons.js";

interface WorkspaceProps {
  readonly api?: LibraryApi;
  readonly user: User;
  readonly onLogout: () => Promise<void>;
}

type LoadState = "idle" | "loading" | "ready" | "error";
type BookFormState = { readonly mode: "add" } | { readonly mode: "edit"; readonly bookId: string };
type LibraryFormState =
  | { readonly mode: "create" }
  | { readonly mode: "edit"; readonly libraryId: string };

interface ToastState {
  readonly id: number;
  readonly message: string;
  readonly error: boolean;
}

const BOOKS_EMPTY_MESSAGE = "Cette bibliothèque est vide.";

export function Workspace({ api = libraryApi, user, onLogout }: WorkspaceProps) {
  const [libraries, setLibraries] = useState<LibrarySummary[]>([]);
  const [librariesState, setLibrariesState] = useState<LoadState>("loading");
  const [librariesError, setLibrariesError] = useState("");
  const [activeLibraryId, setActiveLibraryId] = useState<string | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [loadError, setLoadError] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");
  const [panelBookId, setPanelBookId] = useState<string | null>(null);
  const [formState, setFormState] = useState<BookFormState | null>(null);
  const [deleteBookId, setDeleteBookId] = useState<string | null>(null);
  const [libraryForm, setLibraryForm] = useState<LibraryFormState | null>(null);
  const [deleteLibraryId, setDeleteLibraryId] = useState<string | null>(null);
  const [shareLibraryId, setShareLibraryId] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<InvitationForUser[]>([]);
  const [invitationBusyId, setInvitationBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [resultsMessage, setResultsMessage] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const booksRequest = useRef(0);

  const notify = useCallback((message: string, error = false): void => {
    setToast({ id: Date.now(), message, error });
  }, []);

  const loadLibraries = useCallback(async (): Promise<void> => {
    setLibrariesState("loading");
    setLibrariesError("");
    try {
      const loaded = await api.listLibraries();
      setLibraries(loaded);
      setActiveLibraryId((current) =>
        current !== null && loaded.some((library) => library.id === current)
          ? current
          : (loaded[0]?.id ?? null),
      );
      setLibrariesState("ready");
    } catch (error) {
      setLibrariesError(toErrorMessage(error, "Impossible de charger vos bibliothèques."));
      setLibrariesState("error");
    }
  }, [api]);

  useEffect(() => {
    void loadLibraries();
  }, [loadLibraries]);

  const loadInvitations = useCallback(async (): Promise<void> => {
    try {
      setInvitations(await api.listInvitations());
    } catch (error) {
      notify(toErrorMessage(error, "Impossible de charger les invitations."), true);
    }
  }, [api, notify]);

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  const loadBooks = useCallback(
    async (libraryId: string): Promise<void> => {
      const request = ++booksRequest.current;
      setLoadState("loading");
      setLoadError("");
      try {
        const loaded = await api.listBooks(libraryId);
        if (request !== booksRequest.current) return;
        setBooks(loaded);
        setLoadState("ready");
      } catch (error) {
        if (request !== booksRequest.current) return;
        setLoadError(toErrorMessage(error, "Impossible de charger la bibliothèque."));
        setLoadState("error");
      }
    },
    [api],
  );

  useEffect(() => {
    booksRequest.current += 1;
    setBooks([]);
    setActiveFilter("all");
    setQuery("");
    setPanelBookId(null);
    setFormState(null);
    setDeleteBookId(null);
    setResultsMessage("");
    setLoadError("");
    if (activeLibraryId) void loadBooks(activeLibraryId);
    else setLoadState("idle");
  }, [activeLibraryId, loadBooks]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeLibrary = useMemo(
    () =>
      activeLibraryId
        ? (libraries.find((library) => library.id === activeLibraryId) ?? null)
        : null,
    [libraries, activeLibraryId],
  );
  const sharingLibrary = useMemo(
    () =>
      shareLibraryId
        ? (libraries.find((library) => library.id === shareLibraryId) ?? null)
        : null,
    [libraries, shareLibraryId],
  );
  const editingLibrary = useMemo(
    () =>
      libraryForm?.mode === "edit"
        ? (libraries.find((library) => library.id === libraryForm.libraryId) ?? null)
        : null,
    [libraries, libraryForm],
  );
  const deletingLibrary = useMemo(
    () =>
      deleteLibraryId
        ? (libraries.find((library) => library.id === deleteLibraryId) ?? null)
        : null,
    [deleteLibraryId, libraries],
  );
  const selectedBook = useMemo(
    () => (panelBookId ? (books.find((book) => book.id === panelBookId) ?? null) : null),
    [books, panelBookId],
  );
  const editingBook = useMemo(
    () =>
      formState?.mode === "edit"
        ? (books.find((book) => book.id === formState.bookId) ?? null)
        : null,
    [books, formState],
  );
  const deletingBook = useMemo(
    () => (deleteBookId ? (books.find((book) => book.id === deleteBookId) ?? null) : null),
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
        (book) =>
          (activeFilter === "all" || book.status === activeFilter) && matchesSearch(book, query),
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
    if (libraryForm?.mode === "edit" && !editingLibrary) setLibraryForm(null);
  }, [editingLibrary, libraryForm]);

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
        setResultsMessage(`${plural(visibleBooks.length, "livre", "livres")} dans cette bibliothèque.`);
      } else if (visibleBooks.length === 0) {
        setResultsMessage(FILTERS[activeFilter].emptyTitle ?? "Aucun livre.");
      } else {
        const suffix =
          activeFilter === "to-read" ? "à lire" : activeFilter === "reading" ? "en cours" : "lus";
        setResultsMessage(`${plural(visibleBooks.length, "livre", "livres")} ${suffix}.`);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [activeFilter, books.length, loadState, query, searchActive, visibleBooks.length]);

  const anyDialogOpen =
    selectedBook !== null ||
    formState !== null ||
    deletingBook !== null ||
    libraryForm !== null ||
    deletingLibrary !== null ||
    sharingLibrary !== null;
  useEffect(() => {
    document.documentElement.classList.toggle("has-dialog", anyDialogOpen);
    return () => document.documentElement.classList.remove("has-dialog");
  }, [anyDialogOpen]);

  const ensureBookVisible = useCallback((book: Book): void => {
    setActiveFilter((current) =>
      current === "all" || current === book.status ? current : book.status,
    );
    setQuery((current) => (current.trim() === "" || matchesSearch(book, current) ? current : ""));
  }, []);

  function requireActiveLibrary(): string {
    if (!activeLibraryId) throw new Error("Bibliothèque introuvable.");
    return activeLibraryId;
  }

  async function handleCreateLibrary(name: string): Promise<void> {
    const created = await api.createLibrary({ name });
    setLibraries((current) => [...current, created]);
    setActiveLibraryId(created.id);
    notify(`La bibliothèque ${quote(created.name)} a été créée.`);
  }

  async function handleRenameLibrary(id: string, name: string): Promise<void> {
    const updated = await api.updateLibrary(id, { name });
    setLibraries((current) => current.map((library) => (library.id === id ? updated : library)));
    notify(`La bibliothèque ${quote(updated.name)} a été renommée.`);
  }

  async function handleDeleteLibrary(): Promise<void> {
    if (!deleteLibraryId) return;
    const target = libraries.find((library) => library.id === deleteLibraryId) ?? null;
    await api.deleteLibrary(deleteLibraryId);
    const remaining = libraries.filter((library) => library.id !== deleteLibraryId);
    setLibraries(remaining);
    setDeleteLibraryId(null);
    setActiveLibraryId((current) =>
      current === deleteLibraryId ? (remaining[0]?.id ?? null) : current,
    );
    notify(`La bibliothèque ${quote(target?.name ?? "")} a été supprimée.`);
  }

  async function handleAcceptInvitation(invitation: InvitationForUser): Promise<void> {
    if (invitationBusyId) return;
    setInvitationBusyId(invitation.id);
    try {
      await api.acceptInvitation(invitation.id);
      setInvitations((current) => current.filter((item) => item.id !== invitation.id));
      await loadLibraries();
      notify(`Vous avez rejoint la bibliothèque ${quote(invitation.libraryName)}.`);
    } catch (error) {
      notify(toErrorMessage(error, "Impossible d’accepter cette invitation."), true);
    } finally {
      setInvitationBusyId(null);
    }
  }

  async function handleDeclineInvitation(invitation: InvitationForUser): Promise<void> {
    if (invitationBusyId) return;
    setInvitationBusyId(invitation.id);
    try {
      await api.declineInvitation(invitation.id);
      setInvitations((current) => current.filter((item) => item.id !== invitation.id));
      notify(`L’invitation à la bibliothèque ${quote(invitation.libraryName)} a été refusée.`);
    } catch (error) {
      notify(toErrorMessage(error, "Impossible de refuser cette invitation."), true);
    } finally {
      setInvitationBusyId(null);
    }
  }

  async function handleLeaveLibrary(libraryId: string): Promise<void> {
    const target = libraries.find((library) => library.id === libraryId) ?? null;
    await api.leaveLibrary(libraryId);
    const remaining = libraries.filter((library) => library.id !== libraryId);
    setLibraries(remaining);
    setShareLibraryId(null);
    setActiveLibraryId((current) =>
      current === libraryId ? (remaining[0]?.id ?? null) : current,
    );
    notify(`Vous avez quitté la bibliothèque ${quote(target?.name ?? "")}.`);
  }

  async function handleCreate(payload: CreateBookPayload): Promise<void> {
    const libraryId = requireActiveLibrary();
    const created = await api.createBook(libraryId, payload);
    setBooks((current) => [created, ...current]);
    ensureBookVisible(created);
    notify(`${quote(created.title)} a été ajouté à la bibliothèque.`);
  }

  async function handleUpdateFromForm(id: string, payload: UpdateBookPayload): Promise<void> {
    const libraryId = requireActiveLibrary();
    const updated = await api.updateBook(libraryId, id, payload);
    setBooks((current) => current.map((book) => (book.id === updated.id ? updated : book)));
  }

  async function updateFromPanel(
    id: string,
    patch: { status?: ReadingStatus; rating?: Rating | null; review?: string },
  ): Promise<Book> {
    const libraryId = requireActiveLibrary();
    const updated = await api.updateBook(libraryId, id, patch);
    setBooks((current) => current.map((book) => (book.id === updated.id ? updated : book)));
    return updated;
  }

  async function handleDeleteBook(): Promise<void> {
    if (!deleteBookId) return;
    const libraryId = requireActiveLibrary();
    const target = books.find((book) => book.id === deleteBookId) ?? null;
    await api.deleteBook(libraryId, deleteBookId);
    setBooks((current) => current.filter((book) => book.id !== deleteBookId));
    if (panelBookId === deleteBookId) setPanelBookId(null);
    setDeleteBookId(null);
    notify(`${quote(target?.title ?? "Le livre")} a été retiré de la bibliothèque.`);
  }

  async function handleLogout(): Promise<void> {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } catch (error) {
      setLoggingOut(false);
      notify(toErrorMessage(error, "Impossible de vous déconnecter."), true);
    }
  }

  const displaySummary =
    summary.total === 0
      ? "Aucun livre pour l’instant."
      : `${plural(summary.total, "livre", "livres")} · ${summary.reading} en cours · ${plural(summary.read, "lu", "lus")}`;

  function clearSearchAndFocus(): void {
    setQuery("");
    window.setTimeout(() => document.getElementById("search-input")?.focus(), 0);
  }

  const showLibraryBar = librariesState === "ready" && activeLibrary !== null;
  const bookLoading = activeLibrary !== null && (loadState === "idle" || loadState === "loading");

  return (
    <>
      <header className="site-header">
        <div className="wrap site-header__inner">
          <div className="brand">
            <span className="brand__name">Mediatech</span>
            <span className="brand__sub">Carnet de lecture</span>
          </div>
          <div className="account">
            <span className="account__identity">
              <span className="account__avatar" aria-hidden="true">{monogram(user.displayName)}</span>
              <span className="account__name">{user.displayName}</span>
            </span>
            <button
              className="linklike account__logout"
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
            >
              {loggingOut ? "Déconnexion…" : "Se déconnecter"}
            </button>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <div className="wrap">
          <div className={`masthead${showLibraryBar ? " masthead--with-library" : ""}`}>
            {showLibraryBar && activeLibrary ? (
              <LibraryBar
                libraries={libraries}
                activeLibrary={activeLibrary}
                onSelect={setActiveLibraryId}
                onCreate={() => setLibraryForm({ mode: "create" })}
                onRename={(library) => setLibraryForm({ mode: "edit", libraryId: library.id })}
                onDelete={(library) => setDeleteLibraryId(library.id)}
                onShare={(library) => setShareLibraryId(library.id)}
              />
            ) : null}
            <div className="masthead__head">
              <div className="masthead__text">
                <h1 className="page-title" id="page-title">
                  {activeLibrary?.name ?? "Mes bibliothèques"}
                </h1>
                {activeLibrary && activeLibrary.role === "member" ? (
                  <p className="library-shared-by">Partagée par {activeLibrary.ownerName}</p>
                ) : null}
                {activeLibrary && loadState === "ready" ? (
                  <p className="summary">{displaySummary}</p>
                ) : null}
              </div>
              {activeLibrary ? (
                <div className="masthead__actions">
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
              ) : null}
            </div>
          </div>

          <InvitationsPanel
            invitations={invitations}
            busyId={invitationBusyId}
            onAccept={handleAcceptInvitation}
            onDecline={handleDeclineInvitation}
          />

          <section className="library" aria-labelledby="page-title">
            {librariesState === "loading" ? (
              <div className="empty app-state" role="status" aria-live="polite">
                <p className="empty__text">Chargement de vos bibliothèques…</p>
              </div>
            ) : null}

            {librariesState === "error" ? (
              <EmptyState
                icon="i-alert"
                title="Impossible de charger vos bibliothèques."
                text={librariesError}
                actions={
                  <button className="btn btn--primary" type="button" onClick={() => void loadLibraries()}>
                    Réessayer
                  </button>
                }
              />
            ) : null}

            {librariesState === "ready" && activeLibrary === null ? (
              <EmptyState
                icon="i-book"
                variant="library"
                title="Créez votre première bibliothèque."
                text="Une bibliothèque rassemble vos livres. Vous pouvez y inviter d’autres comptes locaux."
                actions={
                  <button
                    className="btn btn--primary"
                    type="button"
                    onClick={() => setLibraryForm({ mode: "create" })}
                  >
                    <Icon name="i-plus" />
                    <span>Nouvelle bibliothèque</span>
                  </button>
                }
              />
            ) : null}

            {activeLibrary !== null && bookLoading ? (
              <div className="empty app-state" role="status" aria-live="polite">
                <p className="empty__text">Chargement de la bibliothèque…</p>
              </div>
            ) : null}

            {activeLibrary !== null && loadState === "error" ? (
              <EmptyState
                icon="i-alert"
                title="Impossible de charger la bibliothèque."
                text={loadError}
                actions={
                  <button
                    className="btn btn--primary"
                    type="button"
                    onClick={() => void loadBooks(activeLibrary.id)}
                  >
                    Réessayer
                  </button>
                }
              />
            ) : null}

            {activeLibrary !== null && loadState === "ready" && books.length === 0 ? (
              <EmptyState
                icon="i-book"
                variant="library"
                title="Commencez cette bibliothèque."
                text="Ajoutez un premier livre : il apparaîtra ici avec son statut, sa note et vos impressions."
                actions={
                  <button
                    className="btn btn--primary"
                    type="button"
                    onClick={() => setFormState({ mode: "add" })}
                  >
                    <Icon name="i-plus" />
                    <span>Ajouter un premier livre</span>
                  </button>
                }
              />
            ) : null}

            {activeLibrary !== null && loadState === "ready" && books.length > 0 ? (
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
                        text={`${plural(searchElsewhereCount, "livre", "livres")} ${searchElsewhereCount > 1 ? "correspondent" : "correspond"} à votre recherche dans d’autres filtres de la bibliothèque.`}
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
                        text={`Votre recherche ${quote(query.trim())} ne correspond à aucun titre, auteur, ISBN, tag ou description de cette bibliothèque. Vérifiez l’orthographe ou essayez un autre mot.`}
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
          <p>Carnet de lecture. Chaque bibliothèque reste privée jusqu’à votre invitation.</p>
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
        onSearchMetadata={(searchQuery: string): Promise<BookMetadata[]> =>
          api.searchMetadata(searchQuery)
        }
      />

      <ConfirmDialog
        open={deletingBook !== null}
        title={`Retirer ${quote(deletingBook?.title ?? "ce livre")} ?`}
        body="Le livre et les suivis de lecture de tous les membres seront définitivement supprimés."
        confirmLabel="Retirer le livre"
        danger
        onConfirm={handleDeleteBook}
        onClose={() => setDeleteBookId(null)}
      />

      <LibraryFormDialog
        open={libraryForm !== null}
        mode={libraryForm?.mode ?? "create"}
        library={editingLibrary}
        onClose={() => setLibraryForm(null)}
        onCreate={handleCreateLibrary}
        onRename={handleRenameLibrary}
      />

      <ConfirmDialog
        open={deletingLibrary !== null}
        title={`Supprimer ${quote(deletingLibrary?.name ?? "cette bibliothèque")} ?`}
        body="La bibliothèque, ses livres et les suivis de lecture de ses membres seront définitivement supprimés."
        confirmLabel="Supprimer la bibliothèque"
        danger
        onConfirm={handleDeleteLibrary}
        onClose={() => setDeleteLibraryId(null)}
      />

      <ShareLibraryDialog
        open={sharingLibrary !== null}
        library={sharingLibrary}
        currentUserId={user.id}
        api={api}
        onClose={() => setShareLibraryId(null)}
        onLeave={handleLeaveLibrary}
        onNotify={(message) => notify(message)}
      />
    </>
  );
}
