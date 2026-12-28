import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pickDefaultLibraryId } from "../domain/accounts.js";
import { loanCounterparties } from "../domain/loans.js";
import { matchesSearch, normalizeTag, normalizeTags, readingSummary } from "../domain/library.js";
import {
  countBooksInLocation,
  libraryLocationPathLabels,
  locationLevelForParent,
  locationSubtreeIds,
  matchesLocationFilter,
  type LocationFilter,
} from "../domain/locations.js";
import type {
  Book,
  LoanView,
  Location,
  LocationLevel,
  Rating,
  ReadingStatus,
  User,
} from "../domain/types.js";
import type {
  AssistantExternalBookResult,
  BookMetadata,
  CreateBookPayload,
  CreateLoanPayload,
  InvitationForUser,
  LibrarySummary,
  UpdateBookPayload,
} from "../shared/api.js";
import { isAssistantImageContentType } from "../shared/assistant.js";
import { libraryApi, type LibraryApi } from "./api.js";
import {
  clearBookFormSession,
  loadBookFormSession,
  saveBookFormSession,
  type BookFormDraft,
  type StoredBookForm,
} from "./book-form-session.js";
import { ActiveFilters } from "./components/ActiveFilters.js";
import { AssistantPanel } from "./components/AssistantPanel.js";
import { BookCard } from "./components/BookCard.js";
import { BookFormDialog } from "./components/BookFormDialog.js";
import { BookTable } from "./components/BookTable.js";
import { BookPanel } from "./components/BookPanel.js";
import { ConfirmDialog } from "./components/ConfirmDialog.js";
import { EmptyState } from "./components/EmptyState.js";
import { FilterDialog } from "./components/FilterDialog.js";
import { FilterRail } from "./components/FilterRail.js";
import { InstallAppButton } from "./components/InstallAppButton.js";
import { InvitationsPanel } from "./components/InvitationsPanel.js";
import { LibrariesDialog } from "./components/LibrariesDialog.js";
import { LibraryFormDialog } from "./components/LibraryFormDialog.js";
import { MobileAppBar } from "./components/MobileAppBar.js";
import { MobileBookList } from "./components/MobileBookList.js";
import { MobileBottomNav } from "./components/MobileBottomNav.js";
import { MobileControlsDialog } from "./components/MobileControlsDialog.js";
import { MobileListSummary } from "./components/MobileListSummary.js";
import { MobileSettingsDialog } from "./components/MobileSettingsDialog.js";
import { MembersDialog } from "./components/MembersDialog.js";
import { TagsDialog } from "./components/TagsDialog.js";
import { ThemeHeaderArt } from "./components/ThemeHeaderArt.js";
import { ShareLibraryDialog } from "./components/ShareLibraryDialog.js";
import { LibraryToolbar } from "./components/LibraryToolbar.js";
import { ListControls } from "./components/ListControls.js";
import { LocationManagerDialog } from "./components/LocationManagerDialog.js";
import { LocationNameDialog } from "./components/LocationNameDialog.js";
import { LoanDialog } from "./components/LoanDialog.js";
import { MoveBookDialog } from "./components/MoveBookDialog.js";
import { FILTERS, type FilterKey } from "./filters.js";
import { monogram, plural, quote, toErrorMessage } from "./format.js";
import { Icon } from "./icons.js";
import { libraryDisplayName } from "./library-labels.js";
import {
  missingInfoStateForBook,
  planMissingInfo,
  selectMissingMetadata,
  type MissingInfoOutcome,
} from "./missing-info.js";
import type { InstallPromptEvent } from "./pwa.js";
import {
  activeFacetCount,
  hasActiveFacets,
  infoFacetCounts,
  loadListPreferences,
  loadMobileView,
  loanFacetCounts,
  matchesInfoFilter,
  matchesLoanFilter,
  matchesFacetFilters,
  ratingFacetCounts,
  saveListPreferences,
  saveMobileView,
  sortBooks,
  tagFacetCounts,
  tagFacetOptions,
  type BookSort,
  type BookView,
  type FacetSelection,
  type InfoFilter,
  type LoanFilter,
  type RatingFilter,
} from "./list-query.js";
import { MOBILE_MEDIA_QUERY, useMediaQuery } from "./use-media-query.js";

interface WorkspaceProps {
  readonly api?: LibraryApi;
  readonly user: User;
  readonly onLogout: () => Promise<void>;
  readonly installPrompt: InstallPromptEvent | null;
  readonly appInstalled: boolean;
  readonly onInstallPromptConsumed: () => void;
}

type LoadState = "idle" | "loading" | "ready" | "error";
type BookFormState =
  | { readonly mode: "add"; readonly prefill?: BookMetadata }
  | { readonly mode: "edit"; readonly bookId: string };
type LibraryFormState =
  | { readonly mode: "create" }
  | { readonly mode: "edit"; readonly libraryId: string };
type LocationNameFormState =
  | {
      readonly mode: "add";
      readonly libraryId: string;
      readonly parentId: string | null;
      readonly level: LocationLevel;
    }
  | { readonly mode: "rename"; readonly locationId: string };

interface ToastState {
  readonly id: number;
  readonly message: string;
  readonly error: boolean;
}

export function Workspace({
  api = libraryApi,
  user,
  onLogout,
  installPrompt,
  appInstalled,
  onInstallPromptConsumed,
}: WorkspaceProps) {
  const isMobile = useMediaQuery(MOBILE_MEDIA_QUERY);
  const [libraries, setLibraries] = useState<LibrarySummary[]>([]);
  const [librariesState, setLibrariesState] = useState<LoadState>("loading");
  const [librariesError, setLibrariesError] = useState("");
  const [books, setBooks] = useState<Book[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loans, setLoans] = useState<LoanView[]>([]);
  const [loansToday, setLoansToday] = useState("");
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [loadError, setLoadError] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [locationFilter, setLocationFilter] = useState<LocationFilter>({ kind: "all" });
  const [tagFilters, setTagFilters] = useState<Set<string>>(new Set());
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>("all");
  const [infoFilter, setInfoFilter] = useState<InfoFilter>("all");
  const [loanFilter, setLoanFilter] = useState<LoanFilter>("all");
  const [sort, setSort] = useState<BookSort>(() => loadListPreferences().sort);
  const [view, setView] = useState<BookView>(() => loadListPreferences().view);
  const [mobileView, setMobileView] = useState<BookView>(() => loadMobileView());
  const [librariesDialogOpen, setLibrariesDialogOpen] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [desktopSettingsOpen, setDesktopSettingsOpen] = useState(false);
  const [tagsDialogOpen, setTagsDialogOpen] = useState(false);
  const [membersDialogOpen, setMembersDialogOpen] = useState(false);
  const [filterDialogOpen, setFilterDialogOpen] = useState(false);
  const [locationManagerOpen, setLocationManagerOpen] = useState(false);
  const [locationNameForm, setLocationNameForm] = useState<LocationNameFormState | null>(null);
  const [deleteLocationId, setDeleteLocationId] = useState<string | null>(null);
  const [movingBookId, setMovingBookId] = useState<string | null>(null);
  const [loanForm, setLoanForm] = useState<{ bookId: string; loanId: string | null } | null>(null);
  const [loanMemberNames, setLoanMemberNames] = useState<string[]>([]);
  const [deletingLoan, setDeletingLoan] = useState<{ bookId: string; loanId: string } | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [panelBookId, setPanelBookId] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [descriptionPhotoAvailable, setDescriptionPhotoAvailable] = useState(false);
  const [pendingAssistantBook, setPendingAssistantBook] = useState<{
    readonly libraryId: string;
    readonly bookId: string;
  } | null>(null);
  const [restoredBookForm] = useState(() => loadBookFormSession(user.id));
  const [formState, setFormState] = useState<BookFormState | null>(() => {
    const form = restoredBookForm?.form;
    if (!form) return null;
    return form.mode === "edit" ? { mode: "edit", bookId: form.bookId } : { mode: "add" };
  });
  const [initialFormDraft, setInitialFormDraft] = useState<BookFormDraft | null>(
    () => restoredBookForm?.draft ?? null,
  );
  const [deleteBookId, setDeleteBookId] = useState<string | null>(null);
  const [libraryForm, setLibraryForm] = useState<LibraryFormState | null>(null);
  const [deleteLibraryId, setDeleteLibraryId] = useState<string | null>(null);
  const [shareLibraryId, setShareLibraryId] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<InvitationForUser[]>([]);
  const [invitationBusyId, setInvitationBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const booksRequest = useRef(0);
  const memberRequest = useRef(0);
  const panelTriggerRef = useRef<HTMLElement | null>(null);
  const assistantTriggerRef = useRef<HTMLElement | null>(null);
  const bookFormDraftRef = useRef<BookFormDraft | null>(initialFormDraft);
  const bookFormStateRef = useRef<BookFormState | null>(formState);
  bookFormStateRef.current = formState;

  const notify = useCallback((message: string, error = false): void => {
    setToast({ id: Date.now(), message, error });
  }, []);

  function storedBookForm(state: BookFormState): StoredBookForm {
    return state.mode === "edit"
      ? { mode: "edit", bookId: state.bookId }
      : { mode: "add" };
  }

  function persistBookForm(state: BookFormState, draft: BookFormDraft | null): void {
    saveBookFormSession(user.id, { form: storedBookForm(state), draft });
  }

  function openBookForm(state: BookFormState): void {
    bookFormDraftRef.current = null;
    setInitialFormDraft(null);
    setFormState(state);
  }

  function closeBookForm(): void {
    bookFormDraftRef.current = null;
    setInitialFormDraft(null);
    setFormState(null);
    clearBookFormSession(user.id);
  }

  function handleBookFormDraftChange(draft: BookFormDraft): void {
    bookFormDraftRef.current = draft;
    const current = bookFormStateRef.current;
    if (current !== null) persistBookForm(current, draft);
  }

  useEffect(() => {
    if (formState === null) {
      clearBookFormSession(user.id);
      return;
    }
    persistBookForm(formState, bookFormDraftRef.current);
  }, [formState, user.id]);

  const loadLibraries = useCallback(async (): Promise<void> => {
    setLibrariesState("loading");
    setLibrariesError("");
    try {
      const loaded = await api.listLibraries();
      setLibraries(loaded);
      setLibrariesState("ready");
    } catch (error) {
      setLibrariesError(toErrorMessage(error, "Impossible de charger vos bibliothèques."));
      setLibrariesState("error");
    }
  }, [api]);

  useEffect(() => {
    void loadLibraries();
  }, [loadLibraries]);

  useEffect(() => {
    const getVision = api.getAssistantVision;
    if (typeof getVision !== "function") return;
    let cancelled = false;
    void getVision()
      .then((capability) => {
        if (!cancelled) setDescriptionPhotoAvailable(capability.available);
      })
      .catch(() => {
        if (!cancelled) setDescriptionPhotoAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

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

  const libraryDataKey = libraries.map((library) => library.id).join("|");

  const loadLibraryData = useCallback(
    async (libraryIds: readonly string[]): Promise<void> => {
      const request = ++booksRequest.current;
      if (libraryIds.length === 0) {
        setBooks([]);
        setLocations([]);
        setLoans([]);
        setLoansToday("");
        setLoadError("");
        setLoadState("ready");
        return;
      }
      setLoadState("loading");
      setLoadError("");
      try {
        const groups = await Promise.all(
          libraryIds.map(async (libraryId) => {
            const [loadedBooks, loadedLocations, loadedLoans] = await Promise.all([
              api.listBooks(libraryId),
              api.listLocations(libraryId),
              api.listLoans(libraryId),
            ]);
            return { books: loadedBooks, locations: loadedLocations, loans: loadedLoans };
          }),
        );
        if (request !== booksRequest.current) return;
        setBooks(groups.flatMap((group) => group.books));
        setLocations(groups.flatMap((group) => group.locations));
        setLoans(groups.flatMap((group) => [...group.loans.loans]));
        setLoansToday(groups.find((group) => group.loans.today !== "")?.loans.today ?? "");
        setLoadState("ready");
      } catch (error) {
        if (request !== booksRequest.current) return;
        setLoadError(toErrorMessage(error, "Impossible de charger les livres."));
        setLoadState("error");
      }
    },
    [api],
  );

  useEffect(() => {
    if (librariesState !== "ready") return;
    void loadLibraryData(libraries.map((library) => library.id));
    // Le chargement dépend uniquement de la liste des identifiants ; un renommage
    // ou un changement de bibliothèque par défaut ne recharge pas les livres.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [librariesState, libraryDataKey, loadLibraryData]);

  useEffect(() => {
    if (pendingAssistantBook === null) return;
    if (librariesState !== "ready" || loadState !== "ready") return;
    if (!books.some((book) => book.id === pendingAssistantBook.bookId)) {
      setPendingAssistantBook(null);
      notify("Ce livre n’est plus accessible.", true);
      return;
    }
    setPanelBookId(pendingAssistantBook.bookId);
    setPendingAssistantBook(null);
  }, [books, librariesState, loadState, notify, pendingAssistantBook]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    saveListPreferences({ sort, view });
  }, [sort, view]);

  useEffect(() => {
    if (isMobile) saveMobileView(mobileView);
  }, [isMobile, mobileView]);

  useEffect(() => {
    if (isMobile) return;
    setLibrariesDialogOpen(false);
    setMobileControlsOpen(false);
    setMobileSettingsOpen(false);
  }, [isMobile]);

  useEffect(() => {
    if (isMobile) setDesktopSettingsOpen(false);
  }, [isMobile]);

  const defaultLibraryId = useMemo(() => pickDefaultLibraryId(libraries), [libraries]);
  const libraryDisplayNames = useMemo(
    () => new Map(libraries.map((library) => [library.id, libraryDisplayName(library)])),
    [libraries],
  );
  const locationLibraries = useMemo(
    () =>
      libraries.map((library) => ({
        ...library,
        name: libraryDisplayName(library),
      })),
    [libraries],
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
  const locationLabels = useMemo(
    () => libraryLocationPathLabels(locationLibraries, locations),
    [locationLibraries, locations],
  );
  const bookLocationLabel = useCallback(
    (book: Book): string => {
      const path =
        book.locationId === null ? undefined : locationLabels.get(book.locationId);
      if (path !== undefined) return path;
      const libraryName = libraryDisplayNames.get(book.libraryId);
      return libraryName === undefined ? "Non rangé" : `${libraryName} › Non rangé`;
    },
    [libraryDisplayNames, locationLabels],
  );
  const deletingLocation = useMemo(
    () => (deleteLocationId ? (locations.find((location) => location.id === deleteLocationId) ?? null) : null),
    [deleteLocationId, locations],
  );
  const movingBook = useMemo(
    () => (movingBookId ? (books.find((book) => book.id === movingBookId) ?? null) : null),
    [books, movingBookId],
  );
  const selectedLocationLabel = useMemo(
    () => (selectedBook ? bookLocationLabel(selectedBook) : null),
    [bookLocationLabel, selectedBook],
  );
  const activeLoans = useMemo(() => {
    const byBook = new Map<string, LoanView>();
    for (const loan of loans) {
      if (loan.returnedOn === null) byBook.set(loan.bookId, loan);
    }
    return byBook;
  }, [loans]);
  const selectedBookLoans = useMemo(
    () => (selectedBook ? loans.filter((loan) => loan.bookId === selectedBook.id) : []),
    [loans, selectedBook],
  );
  const loanFormBook = useMemo(
    () => (loanForm ? (books.find((book) => book.id === loanForm.bookId) ?? null) : null),
    [books, loanForm],
  );
  const loanFormLoan = useMemo(
    () =>
      loanForm?.loanId ? (loans.find((loan) => loan.id === loanForm.loanId) ?? null) : null,
    [loanForm, loans],
  );
  const deletingLoanItem = useMemo(
    () => (deletingLoan ? (loans.find((loan) => loan.id === deletingLoan.loanId) ?? null) : null),
    [deletingLoan, loans],
  );
  const deletingLoanBook = useMemo(
    () =>
      deletingLoan ? (books.find((book) => book.id === deletingLoan.bookId) ?? null) : null,
    [books, deletingLoan],
  );
  const loanNameSuggestions = useMemo(() => {
    const names = [...loanMemberNames, ...loanCounterparties(loans)];
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const name of names) {
      const key = name.toLocaleLowerCase("fr");
      if (name === "" || seen.has(key)) continue;
      seen.add(key);
      unique.push(name);
    }
    return unique;
  }, [loans, loanMemberNames]);

  const summary = useMemo(() => readingSummary(books), [books]);
  const activeLentCount = useMemo(
    () => [...activeLoans.values()].filter((loan) => loan.direction === "lent").length,
    [activeLoans],
  );
  const activeBorrowedCount = useMemo(
    () => [...activeLoans.values()].filter((loan) => loan.direction === "borrowed").length,
    [activeLoans],
  );
  const searchActive = /[\p{L}\p{N}]/u.test(query);
  const facets = useMemo<FacetSelection>(
    () => ({ tags: tagFilters, rating: ratingFilter }),
    [tagFilters, ratingFilter],
  );

  const searchedBooks = useMemo(
    () =>
      books.filter((book) =>
        matchesSearch(
          book,
          query,
          bookLocationLabel(book),
          activeLoans.get(book.id)?.counterparty ?? "",
        ),
      ),
    [activeLoans, bookLocationLabel, books, query],
  );
  const statusSearchedBooks = useMemo(
    () =>
      searchedBooks.filter(
        (book) => activeFilter === "all" || book.status === activeFilter,
      ),
    [activeFilter, searchedBooks],
  );
  const statusCountBooks = useMemo(
    () =>
      searchedBooks.filter(
        (book) =>
          matchesLocationFilter(book, locations, locationFilter) &&
          matchesFacetFilters(book, facets) &&
          matchesInfoFilter(book, infoFilter) &&
          matchesLoanFilter(activeLoans.get(book.id) ?? null, loanFilter),
      ),
    [activeLoans, facets, infoFilter, loanFilter, locationFilter, locations, searchedBooks],
  );
  const facetScopeBooks = useMemo(
    () =>
      statusSearchedBooks.filter(
        (book) =>
          matchesLocationFilter(book, locations, locationFilter) &&
          matchesInfoFilter(book, infoFilter) &&
          matchesLoanFilter(activeLoans.get(book.id) ?? null, loanFilter),
      ),
    [activeLoans, infoFilter, loanFilter, locationFilter, locations, statusSearchedBooks],
  );
  const loanScopeBooks = useMemo(
    () =>
      statusSearchedBooks.filter(
        (book) =>
          matchesLocationFilter(book, locations, locationFilter) &&
          matchesFacetFilters(book, facets) &&
          matchesInfoFilter(book, infoFilter),
      ),
    [facets, infoFilter, locationFilter, locations, statusSearchedBooks],
  );
  const infoScopeBooks = useMemo(
    () =>
      statusSearchedBooks.filter(
        (book) =>
          matchesLocationFilter(book, locations, locationFilter) &&
          matchesFacetFilters(book, facets) &&
          matchesLoanFilter(activeLoans.get(book.id) ?? null, loanFilter),
      ),
    [activeLoans, facets, loanFilter, locationFilter, locations, statusSearchedBooks],
  );
  const locationScopeBooks = useMemo(
    () =>
      statusSearchedBooks.filter(
        (book) =>
          matchesFacetFilters(book, facets) &&
          matchesInfoFilter(book, infoFilter) &&
          matchesLoanFilter(activeLoans.get(book.id) ?? null, loanFilter),
      ),
    [activeLoans, facets, infoFilter, loanFilter, statusSearchedBooks],
  );
  const visibleBooks = useMemo(
    () =>
      sortBooks(
        locationScopeBooks.filter((book) =>
          matchesLocationFilter(book, locations, locationFilter),
        ),
        sort,
        (book) => (book.locationId === null ? null : (locationLabels.get(book.locationId) ?? null)),
      ),
    [locationFilter, locationLabels, locationScopeBooks, locations, sort],
  );

  const tagOptions = useMemo(() => tagFacetOptions(books), [books]);
  const tagCounts = useMemo(
    () => tagFacetCounts(facetScopeBooks, facets, tagOptions),
    [facets, facetScopeBooks, tagOptions],
  );
  const ratingCounts = useMemo(
    () => ratingFacetCounts(facetScopeBooks, facets),
    [facets, facetScopeBooks],
  );
  const infoCounts = useMemo(() => infoFacetCounts(infoScopeBooks), [infoScopeBooks]);
  const loanCounts = useMemo(
    () => loanFacetCounts(loanScopeBooks, (bookId) => activeLoans.get(bookId) ?? null),
    [activeLoans, loanScopeBooks],
  );

  const filteredSummary = useMemo(() => readingSummary(statusCountBooks), [statusCountBooks]);
  const counts: Record<FilterKey, number> = {
    all: filteredSummary.total,
    "to-read": filteredSummary.toRead,
    reading: filteredSummary.reading,
    read: filteredSummary.read,
  };

  const searchElsewhereCount = useMemo(
    () =>
      searchActive && activeFilter !== "all"
        ? searchedBooks.filter(
            (book) =>
              book.status !== activeFilter &&
              matchesLocationFilter(book, locations, locationFilter) &&
              matchesFacetFilters(book, facets) &&
              matchesInfoFilter(book, infoFilter) &&
              matchesLoanFilter(activeLoans.get(book.id) ?? null, loanFilter),
          ).length
        : 0,
    [
      activeFilter,
      activeLoans,
      facets,
      infoFilter,
      loanFilter,
      locationFilter,
      locations,
      query,
      searchActive,
      searchedBooks,
    ],
  );
  const locationFilterLabel = useMemo(() => {
    if (locationFilter.kind === "all") return "Tous les emplacements";
    if (locationFilter.kind === "unlocated") return "Non rangés";
    if (locationFilter.kind === "library") {
      return libraryDisplayNames.get(locationFilter.libraryId) ?? "Bibliothèque introuvable";
    }
    return locationLabels.get(locationFilter.locationId) ?? "Emplacement introuvable";
  }, [libraryDisplayNames, locationFilter, locationLabels]);

  const hasFacetFilters =
    hasActiveFacets(facets) || infoFilter !== "all" || loanFilter !== "all";
  const hasActiveFilters =
    activeFilter !== "all" || hasFacetFilters || locationFilter.kind !== "all";
  const activeFacetFilterCount =
    activeFacetCount(facets) +
    (infoFilter !== "all" ? 1 : 0) +
    (loanFilter !== "all" ? 1 : 0);
  const activeListFilterCount =
    activeFacetFilterCount +
    (activeFilter !== "all" ? 1 : 0) +
    (locationFilter.kind !== "all" ? 1 : 0);
  const resultsText =
    !searchActive && !hasActiveFilters
      ? plural(visibleBooks.length, "livre", "livres")
      : searchActive && !hasActiveFilters
        ? `${plural(visibleBooks.length, "résultat", "résultats")} pour ${quote(query.trim())}`
        : `${plural(visibleBooks.length, "résultat", "résultats")} sur ${plural(books.length, "livre", "livres")}${
            searchActive ? ` pour ${quote(query.trim())}` : ""
          }`;

  useEffect(() => {
    if (loadState === "ready" && books.length === 0) {
      setActiveFilter("all");
      setQuery("");
      setTagFilters(new Set());
      setRatingFilter("all");
      setInfoFilter("all");
      setLoanFilter("all");
      setLocationFilter({ kind: "all" });
      setFilterDialogOpen(false);
    }
  }, [books.length, loadState]);

  useEffect(() => {
    if (formState?.mode === "edit" && loadState === "ready" && !editingBook) closeBookForm();
  }, [editingBook, formState, loadState]);

  useEffect(() => {
    if (librariesState === "ready" && libraries.length === 0 && formState !== null) {
      closeBookForm();
    }
  }, [formState, libraries.length, librariesState]);

  useEffect(() => {
    if (libraryForm?.mode === "edit" && !editingLibrary) setLibraryForm(null);
  }, [editingLibrary, libraryForm]);

  const anyDialogOpen =
    formState !== null ||
    deletingBook !== null ||
    libraryForm !== null ||
    deletingLibrary !== null ||
    sharingLibrary !== null ||
    filterDialogOpen ||
    locationManagerOpen ||
    locationNameForm !== null ||
    deletingLocation !== null ||
    movingBook !== null ||
    loanForm !== null ||
    deletingLoan !== null ||
    librariesDialogOpen ||
    tagsDialogOpen ||
    membersDialogOpen ||
    mobileControlsOpen ||
    mobileSettingsOpen ||
    desktopSettingsOpen;
  const panelOpen = selectedBook !== null;
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("has-dialog", anyDialogOpen);
    root.classList.toggle("has-panel", panelOpen);
    return () => {
      root.classList.remove("has-dialog");
      root.classList.remove("has-panel");
    };
  }, [anyDialogOpen, panelOpen]);

  const ensureBookVisible = useCallback(
    (book: Book): void => {
      setActiveFilter((current) =>
        current === "all" || current === book.status ? current : book.status,
      );
      setLocationFilter({ kind: "all" });
      setQuery((current) => (current.trim() === "" || matchesSearch(book, current) ? current : ""));
      if (!matchesFacetFilters(book, facets)) {
        setTagFilters(new Set());
        setRatingFilter("all");
      }
      if (!matchesInfoFilter(book, infoFilter)) {
        setInfoFilter("all");
      }
      if (!matchesLoanFilter(activeLoans.get(book.id) ?? null, loanFilter)) {
        setLoanFilter("all");
      }
    },
    [activeLoans, facets, infoFilter, loanFilter],
  );

  function handleTagFilterChange(tag: string, checked: boolean): void {
    setTagFilters((current) => {
      const next = new Set(current);
      if (checked) next.add(tag);
      else next.delete(tag);
      return next;
    });
  }

  function clearFilters(): void {
    setActiveFilter("all");
    setTagFilters(new Set());
    setRatingFilter("all");
    setInfoFilter("all");
    setLoanFilter("all");
    setLocationFilter({ kind: "all" });
  }

  function clearLocationFilterForLibrary(libraryId: string): void {
    setLocationFilter((current) => {
      if (current.kind === "library" && current.libraryId === libraryId) {
        return { kind: "all" };
      }
      if (current.kind === "location") {
        const target = locations.find((location) => location.id === current.locationId);
        if (target?.libraryId === libraryId) return { kind: "all" };
      }
      return current;
    });
  }

  function libraryIdForBook(bookId: string): string {
    const book = books.find((candidate) => candidate.id === bookId);
    if (!book) throw new Error("Livre introuvable.");
    return book.libraryId;
  }

  async function handleCreateLibrary(name: string): Promise<void> {
    const created = await api.createLibrary({ name });
    setLibraries((current) => [...current, created]);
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
    const next = target?.isDefault
      ? remaining.map((library, index) => ({ ...library, isDefault: index === 0 }))
      : remaining;
    setLibraries(next);
    setDeleteLibraryId(null);
    clearLocationFilterForLibrary(deleteLibraryId);
    notify(`La bibliothèque ${quote(target?.name ?? "")} a été supprimée.`);
  }

  async function handleSetDefaultLibrary(library: LibrarySummary): Promise<void> {
    try {
      await api.setDefaultLibrary(library.id);
      setLibraries((current) =>
        current.map((item) => ({ ...item, isDefault: item.id === library.id })),
      );
      notify(
        `La bibliothèque ${quote(libraryDisplayName(library))} sera proposée pour les prochains ajouts.`,
      );
    } catch (error) {
      notify(toErrorMessage(error, "Impossible de définir la bibliothèque par défaut."), true);
    }
  }

  async function handleLocationNameSubmit(name: string): Promise<void> {
    if (!locationNameForm) return;
    if (locationNameForm.mode === "rename") {
      const target =
        locations.find((location) => location.id === locationNameForm.locationId) ?? null;
      if (!target) throw new Error("Emplacement introuvable.");
      const updated = await api.updateLocation(target.libraryId, target.id, { name });
      setLocations((current) =>
        current.map((location) => (location.id === updated.id ? updated : location)),
      );
      notify(`L’emplacement ${quote(updated.name)} a été renommé.`);
      return;
    }
    const created = await api.createLocation(locationNameForm.libraryId, {
      name,
      parentId: locationNameForm.parentId,
    });
    setLocations((current) => [...current, created]);
    notify(`L’emplacement ${quote(created.name)} a été créé.`);
  }

  async function handleDeleteLocation(): Promise<void> {
    if (!deleteLocationId) return;
    const target = locations.find((location) => location.id === deleteLocationId) ?? null;
    if (!target) throw new Error("Emplacement introuvable.");
    const ids = locationSubtreeIds(locations, deleteLocationId);
    await api.deleteLocation(target.libraryId, deleteLocationId);
    setLocations((current) => current.filter((location) => !ids.has(location.id)));
    setBooks((current) =>
      current.map((book) =>
        book.locationId !== null && ids.has(book.locationId)
          ? { ...book, locationId: null }
          : book,
      ),
    );
    setDeleteLocationId(null);
    setLocationFilter((current) =>
      current.kind === "location" && ids.has(current.locationId) ? { kind: "all" } : current,
    );
    notify(`L’emplacement ${quote(target?.name ?? "")} a été supprimé.`);
  }

  async function handlePanelRetrieveCover(book: Book): Promise<void> {
    const { cover } = await api.retrieveCover(book.isbn ?? "");
    const updated = await api.updateBook(book.libraryId, book.id, { cover });
    setBooks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    notify(`${quote(updated.title)} : couverture récupérée.`);
  }

  async function handlePanelUploadCover(book: Book, image: File): Promise<void> {
    const { cover } = await api.uploadCover(book.libraryId, image);
    const updated = await api.updateBook(book.libraryId, book.id, { cover });
    setBooks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    notify(`${quote(updated.title)} : couverture téléversée.`);
  }

  async function handlePanelRetrieveMissingInfo(book: Book): Promise<MissingInfoOutcome> {
    const state = missingInfoStateForBook(book);
    const plan = planMissingInfo(state);
    const filled: string[] = [];
    const failures: string[] = [];
    if (!plan.hasMissing || !plan.canSearch) return { filled, failures };

    const payload: UpdateBookPayload = {};
    if (plan.needsMetadata && plan.metadataQuery !== null) {
      try {
        const results = await api.searchMetadata(plan.metadataQuery);
        const patch = selectMissingMetadata(results, state);
        if (patch.author !== undefined) {
          payload.author = patch.author;
          filled.push("auteur");
        }
        if (patch.description !== undefined) {
          payload.description = patch.description;
          filled.push("description");
        }
        if (patch.tags !== undefined) {
          payload.tags = patch.tags;
          filled.push("tags");
        }
        if (patch.filled.length === 0) {
          failures.push("aucune information trouvée dans le catalogue");
        }
      } catch (error) {
        failures.push(toErrorMessage(error, "La recherche de métadonnées est indisponible."));
      }
    }

    if (plan.searchCover) {
      try {
        payload.cover = (await api.retrieveCover(book.isbn ?? "")).cover;
        filled.push("couverture");
      } catch {
        failures.push("couverture introuvable");
      }
    }

    if (Object.keys(payload).length > 0) {
      const updated = await api.updateBook(book.libraryId, book.id, payload);
      setBooks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    }
    return { filled, failures };
  }

  async function handleMoveBook(bookId: string, locationId: string | null): Promise<void> {
    const libraryId = libraryIdForBook(bookId);
    const updated = await api.updateBook(libraryId, bookId, { locationId });
    setBooks((current) => current.map((book) => (book.id === updated.id ? updated : book)));
    setMovingBookId(null);
    if (locationId === null) notify(`${quote(updated.title)} n’est plus rangé.`);
    else notify(`${quote(updated.title)} est rangé dans ${locationLabels.get(locationId) ?? "cet emplacement"}.`);
  }

  function handleOpenLoanDialog(book: Book, loan: LoanView | null): void {
    const request = ++memberRequest.current;
    setLoanMemberNames([]);
    setLoanForm({ bookId: book.id, loanId: loan?.id ?? null });
    void api
      .listLibraryMembers(book.libraryId)
      .then((response) => {
        if (request === memberRequest.current) {
          setLoanMemberNames(response.members.map((member) => member.displayName));
        }
      })
      .catch(() => {
        if (request === memberRequest.current) setLoanMemberNames([]);
      });
  }

  async function handleLoanSubmit(payload: CreateLoanPayload): Promise<void> {
    const target = loanForm;
    if (!target) throw new Error("Prêt introuvable.");
    const targetBook = books.find((book) => book.id === target.bookId) ?? null;
    if (!targetBook) throw new Error("Livre introuvable.");
    const libraryId = targetBook.libraryId;
    const title = targetBook.title;
    if (target.loanId) {
      const updated = await api.updateLoan(libraryId, target.bookId, target.loanId, payload);
      setLoans((current) =>
        current.map((loan) => (loan.id === updated.id ? updated : loan)),
      );
      notify(`${quote(title)} : prêt modifié.`);
      return;
    }
    const created = await api.createLoan(libraryId, target.bookId, payload);
    setLoans((current) => [created, ...current]);
    notify(`${quote(title)} : prêt enregistré.`);
  }

  async function handleReturnLoan(book: Book, loan: LoanView): Promise<void> {
    const updated = await api.returnLoan(book.libraryId, book.id, loan.id);
    setLoans((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    notify(`${quote(book.title)} : prêt marqué comme rendu.`);
  }

  function handleRequestDeleteLoan(book: Book, loan: LoanView): void {
    setDeletingLoan({ bookId: book.id, loanId: loan.id });
  }

  async function handleConfirmDeleteLoan(): Promise<void> {
    if (!deletingLoan) return;
    const libraryId = libraryIdForBook(deletingLoan.bookId);
    const title = deletingLoanBook?.title ?? "ce livre";
    await api.deleteLoan(libraryId, deletingLoan.bookId, deletingLoan.loanId);
    setLoans((current) => current.filter((loan) => loan.id !== deletingLoan.loanId));
    setDeletingLoan(null);
    notify(`Le prêt de ${quote(title)} a été supprimé.`);
  }

  function showUnlocatedBooksFromManager(): void {
    setLocationManagerOpen(false);
    setActiveFilter("all");
    setTagFilters(new Set());
    setRatingFilter("all");
    setInfoFilter("all");
    setLoanFilter("all");
    setLocationFilter({ kind: "unlocated" });
    setQuery("");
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
    const next = target?.isDefault
      ? remaining.map((library, index) => ({ ...library, isDefault: index === 0 }))
      : remaining;
    setLibraries(next);
    setShareLibraryId(null);
    clearLocationFilterForLibrary(libraryId);
    notify(`Vous avez quitté la bibliothèque ${quote(target?.name ?? "")}.`);
  }

  async function handleCreate(libraryId: string, payload: CreateBookPayload): Promise<void> {
    const created = await api.createBook(libraryId, payload);
    setBooks((current) => [created, ...current]);
    ensureBookVisible(created);
    notify(`${quote(created.title)} a été ajouté à la bibliothèque.`);
  }

  async function handleUpdateFromForm(id: string, payload: UpdateBookPayload): Promise<void> {
    const libraryId = libraryIdForBook(id);
    const updated = await api.updateBook(libraryId, id, payload);
    setBooks((current) => current.map((book) => (book.id === updated.id ? updated : book)));
  }

  async function handleTagAction(from: string, to: string | null): Promise<void> {
    const target = to === null ? null : normalizeTag(to);
    if (target !== null && target === "") throw new Error("Le nom du tag est obligatoire.");
    if (target === from) return;
    const affected = books.filter((book) => book.tags.includes(from));
    if (affected.length === 0) return;
    const results = await Promise.allSettled(
      affected.map(async (book) => {
        const tags =
          target === null
            ? book.tags.filter((tag) => tag !== from)
            : normalizeTags(book.tags.map((tag) => (tag === from ? target : tag)));
        return api.updateBook(book.libraryId, book.id, { tags });
      }),
    );
    const updated = new Map<string, Book>();
    let failures = 0;
    for (const result of results) {
      if (result.status === "fulfilled") updated.set(result.value.id, result.value);
      else failures += 1;
    }
    if (updated.size > 0) {
      setBooks((current) => current.map((book) => updated.get(book.id) ?? book));
    }
    if (failures > 0) {
      const failedLabel = `${plural(failures, "livre", "livres")} ${failures > 1 ? "n’ont" : "n’a"} pas pu être mis à jour. Réessayez pour terminer le changement de tag.`;
      notify(
        failedLabel,
        true,
      );
      throw new Error(failedLabel);
    }
    notify(
      target === null
        ? `Le tag ${quote(from)} a été retiré.`
        : `Le tag ${quote(from)} a été renommé en ${quote(target)}.`,
    );
  }

  async function updateBookTracking(
    id: string,
    patch: { status?: ReadingStatus; rating?: Rating | null; review?: string },
  ): Promise<Book> {
    const libraryId = libraryIdForBook(id);
    const updated = await api.updateBook(libraryId, id, patch);
    setBooks((current) => current.map((book) => (book.id === updated.id ? updated : book)));
    return updated;
  }

  async function handleStatusFromList(id: string, status: ReadingStatus): Promise<void> {
    try {
      await updateBookTracking(id, { status });
    } catch (error) {
      notify(toErrorMessage(error, "Le statut n’a pas pu être enregistré."), true);
    }
  }

  function handleOpenPanel(bookId: string, trigger: HTMLElement): void {
    panelTriggerRef.current = trigger;
    setPanelBookId(bookId);
  }

  function handleOpenAssistant(trigger: HTMLElement): void {
    assistantTriggerRef.current = trigger;
    setPanelBookId(null);
    setAssistantOpen(true);
  }

  function handleAssistantOpenBook(libraryId: string, bookId: string): void {
    const target = libraries.find((library) => library.id === libraryId);
    if (!target) {
      notify("Cette bibliothèque n’est plus accessible.", true);
      return;
    }
    setAssistantOpen(false);
    panelTriggerRef.current = assistantTriggerRef.current;
    // La fiche s'ouvre après la fermeture du panneau : ouvrir un Drawer pendant le
    // clic qui ferme le précédent ferait immédiatement passer ce clic pour extérieur.
    setPendingAssistantBook({ libraryId, bookId });
  }

  function handleAssistantAddExternalBook(book: AssistantExternalBookResult): void {
    openBookForm({
      mode: "add",
      prefill: {
        title: book.title,
        author: book.author,
        isbn: book.isbn,
        description: book.description,
        tags: book.tags,
        cover: book.cover,
        source: book.source,
      },
    });
  }

  async function handleDeleteBook(): Promise<void> {
    if (!deleteBookId) return;
    const target = books.find((book) => book.id === deleteBookId) ?? null;
    if (!target) throw new Error("Livre introuvable.");
    const libraryId = target.libraryId;
    await api.deleteBook(libraryId, deleteBookId);
    setBooks((current) => current.filter((book) => book.id !== deleteBookId));
    setLoans((current) => current.filter((loan) => loan.bookId !== deleteBookId));
    if (loanForm?.bookId === deleteBookId) setLoanForm(null);
    if (deletingLoan?.bookId === deleteBookId) setDeletingLoan(null);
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

  const loanSummary = [
    activeLentCount > 0 ? plural(activeLentCount, "prêté", "prêtés") : "",
    activeBorrowedCount > 0 ? plural(activeBorrowedCount, "emprunté", "empruntés") : "",
  ]
    .filter((part) => part !== "")
    .join(" · ");
  const displaySummary =
    summary.total === 0
      ? "Aucun livre pour l’instant."
      : `${plural(summary.total, "livre", "livres")} · ${summary.reading} en cours · ${plural(summary.read, "lu", "lus")}${
          loanSummary === "" ? "" : ` · ${loanSummary}`
        }`;
  function clearSearchAndFocus(): void {
    setQuery("");
    window.setTimeout(() => {
      const input =
        document.getElementById("search-input") ?? document.getElementById("mobile-search-input");
      if (input) {
        input.focus();
        return;
      }
      document.querySelector<HTMLElement>(".mobile-appbar__action")?.focus();
    }, 0);
  }

  const hasLibraries = librariesState === "ready" && libraries.length > 0;
  const mobileHeaderSummary = hasLibraries
    ? `${plural(summary.total, "livre", "livres")} · ${plural(libraries.length, "bibliothèque", "bibliothèques")}`
    : undefined;
  const bookLoading = hasLibraries && (loadState === "idle" || loadState === "loading");
  const showFilterRail =
    !isMobile && hasLibraries && loadState === "ready" && books.length > 0;
  const canOpenMobileControls =
    hasLibraries && loadState === "ready" && books.length > 0;
  const mobileFilterCount =
    activeListFilterCount + (searchActive ? 1 : 0);
  const locationChipLabel =
    locationFilter.kind === "all" ? null : locationFilterLabel;

  const locationFormParent =
    locationNameForm?.mode === "add" && locationNameForm.parentId
      ? (locations.find((location) => location.id === locationNameForm.parentId) ?? null)
      : null;
  const locationFormTarget =
    locationNameForm?.mode === "rename"
      ? (locations.find((location) => location.id === locationNameForm.locationId) ?? null)
      : null;
  const locationFormLibraryId =
    locationNameForm?.mode === "add"
      ? locationNameForm.libraryId
      : (locationFormTarget?.libraryId ?? null);
  const locationFormLibrary =
    locationFormLibraryId === null
      ? null
      : (locationLibraries.find((library) => library.id === locationFormLibraryId) ?? null);
  let locationNameTitle =
    locationFormLibrary === null
      ? "Nouveau bâtiment"
      : `Nouveau bâtiment dans ${quote(locationFormLibrary.name)}`;
  let locationNameHint = "Exemple : Maison, Bureau, résidence secondaire.";
  let locationNameInitial = "";
  let locationNameSubmitLabel = "Créer";
  if (locationNameForm?.mode === "rename") {
    locationNameTitle = `Renommer ${quote(locationFormTarget?.name ?? "cet emplacement")}`;
    locationNameHint = "Le nouveau nom s’appliquera partout dans la bibliothèque.";
    locationNameInitial = locationFormTarget?.name ?? "";
    locationNameSubmitLabel = "Renommer";
  } else if (locationNameForm?.mode === "add" && locationNameForm.level === "room") {
    locationNameTitle = `Nouvelle salle dans ${quote(locationFormParent?.name ?? "ce bâtiment")}`;
    locationNameHint = "Exemple : Salon, Chambre, Bureau.";
  } else if (locationNameForm?.mode === "add" && locationNameForm.level === "shelf") {
    locationNameTitle = `Nouvelle étagère dans ${quote(locationFormParent?.name ?? "cette salle")}`;
    locationNameHint = "Exemple : Étagère A, Étagère du haut.";
  }
  const deletingLocationBookCount = deletingLocation
    ? countBooksInLocation(books, locations, deletingLocation.id)
    : 0;
  const deletingLocationBody =
    "Cette action retire l’emplacement de l’arborescence. Les livres qui y sont rangés, ainsi que ceux de ses sous-emplacements, ne sont pas supprimés : ils passent « Non rangés ». " +
    (deletingLocationBookCount === 0
      ? "Aucun livre n’est rangé ici."
      : `${plural(deletingLocationBookCount, "livre", "livres")} ${deletingLocationBookCount > 1 ? "seront marqués" : "sera marqué"} « Non rangés ».`);

  const bookGrid = (
    <ul className="books" id="books" role="list">
      {visibleBooks.map((book) => (
        <BookCard
          key={book.id}
          book={book}
          loan={activeLoans.get(book.id) ?? null}
          locationLabel={bookLocationLabel(book)}
          locationEmpty={book.locationId === null}
          onOpen={handleOpenPanel}
          onStatusChange={handleStatusFromList}
        />
      ))}
    </ul>
  );

  return (
    <div className="workspace-page">
      {!isMobile ? (
      <header className="site-header">
        <div className="wrap site-header__inner">
          <div className="brand">
            <span className="brand__name">Mediatech</span>
            <span className="brand__sub">Carnet de lecture</span>
          </div>
          <nav className="site-nav" aria-label="Navigation principale">
            <button
              className="site-nav__item is-active"
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-current="page"
            >
              <Icon name="i-books" />
              <span>Carnet</span>
            </button>
            <button
              className="site-nav__item"
              type="button"
              onClick={(event) => handleOpenAssistant(event.currentTarget)}
              data-drawer-trigger=""
            >
              <Icon name="i-sparkle" />
              <span>Bibliothécaire</span>
            </button>
            <button
              className="site-nav__item"
              type="button"
              onClick={() => setDesktopSettingsOpen(true)}
            >
              <Icon name="i-sliders" />
              <span>Réglages</span>
            </button>
          </nav>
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
      ) : null}

      <main id="main" tabIndex={-1}>
        <div className="wrap">
          <div className={`workspace${showFilterRail ? " workspace--with-rail" : ""}`}>
            {showFilterRail ? (
              <FilterRail
                status={activeFilter}
                statusCounts={counts}
                onStatusChange={setActiveFilter}
                libraries={locationLibraries}
                locations={locations}
                locationScopeBooks={locationScopeBooks}
                locationFilter={locationFilter}
                onLocationChange={setLocationFilter}
                facets={facets}
                tagOptions={tagOptions}
                tagCounts={tagCounts}
                ratingCounts={ratingCounts}
                infoFilter={infoFilter}
                infoCounts={infoCounts}
                loanFilter={loanFilter}
                loanCounts={loanCounts}
                canClearFilters={hasActiveFilters}
                onTagChange={handleTagFilterChange}
                onRatingChange={setRatingFilter}
                onInfoChange={setInfoFilter}
                onLoanChange={setLoanFilter}
                onClearFilters={clearFilters}
              />
            ) : null}
            <div className="workspace__main">
              {isMobile ? (
                <MobileAppBar
                  title={hasLibraries ? "Mon carnet" : "Mes bibliothèques"}
                  summary={mobileHeaderSummary}
                  canOpenControls={canOpenMobileControls}
                  canAdd={hasLibraries && loadState === "ready"}
                  activeFilterCount={mobileFilterCount}
                  onOpenControls={() => setMobileControlsOpen(true)}
                  onAdd={() => openBookForm({ mode: "add" })}
                />
              ) : (
              <div className="masthead">
                <div className="masthead__head">
                  <div className="masthead__text">
                    <h1 className="page-title" id="page-title">
                      {hasLibraries ? "Mon carnet" : "Mes bibliothèques"}
                    </h1>
                    {hasLibraries && loadState === "ready" ? (
                      <p className="summary">{displaySummary}</p>
                    ) : null}
                  </div>
                  {hasLibraries && loadState === "ready" ? (
                    <ThemeHeaderArt variant="vignette" />
                  ) : null}
                  {hasLibraries ? (
                    <div className="masthead__actions">
                      <button
                        className="btn btn--secondary"
                        type="button"
                        onClick={() => setLibrariesDialogOpen(true)}
                        aria-haspopup="dialog"
                      >
                        <Icon name="i-book" />
                        <span>Bibliothèques</span>
                      </button>
                      <button
                        className="btn btn--secondary"
                        type="button"
                        onClick={() => setLocationManagerOpen(true)}
                        disabled={loadState !== "ready"}
                      >
                        <Icon name="i-pin" />
                        <span>Gérer les emplacements</span>
                      </button>
                      <InstallAppButton
                        promptEvent={installPrompt}
                        installed={appInstalled}
                        onPromptConsumed={onInstallPromptConsumed}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
              )}

              {!isMobile ? (
              <InvitationsPanel
                invitations={invitations}
                busyId={invitationBusyId}
                onAccept={handleAcceptInvitation}
                onDecline={handleDeclineInvitation}
              />
              ) : null}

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

                {librariesState === "ready" && libraries.length === 0 ? (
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

                {hasLibraries && bookLoading ? (
                  <div className="empty app-state" role="status" aria-live="polite">
                    <p className="empty__text">Chargement des livres…</p>
                  </div>
                ) : null}

                {hasLibraries && loadState === "error" ? (
                  <EmptyState
                    icon="i-alert"
                    title="Impossible de charger les livres."
                    text={loadError}
                    actions={
                      <button
                        className="btn btn--primary"
                        type="button"
                        onClick={() =>
                          void loadLibraryData(libraries.map((library) => library.id))
                        }
                      >
                        Réessayer
                      </button>
                    }
                  />
                ) : null}

                {!isMobile && hasLibraries && loadState === "ready" && books.length === 0 ? (
                  <LibraryToolbar
                    query={query}
                    onQueryChange={setQuery}
                    onAdd={() => openBookForm({ mode: "add" })}
                  />
                ) : null}

                {hasLibraries && loadState === "ready" && books.length === 0 ? (
                  <EmptyState
                    icon="i-book"
                    variant="library"
                    title="Commencez votre carnet."
                    text="Ajoutez un premier livre à l’une de vos bibliothèques : il apparaîtra ici avec son statut, sa note et vos impressions."
                    actions={
                      <button
                        className="btn btn--primary"
                        type="button"
                        onClick={() => openBookForm({ mode: "add" })}
                      >
                        <Icon name="i-plus" />
                        <span>Ajouter un premier livre</span>
                      </button>
                    }
                  />
                ) : null}

                {hasLibraries && loadState === "ready" && books.length > 0 ? (
                  <>
                    {!isMobile ? (
                      <LibraryToolbar
                        query={query}
                        onQueryChange={setQuery}
                        onAdd={() => openBookForm({ mode: "add" })}
                      />
                    ) : null}
                    {!isMobile ? (
                      <>
                        <ListControls
                          sort={sort}
                          view={view}
                          activeFilterCount={activeListFilterCount}
                          onSortChange={setSort}
                          onViewChange={setView}
                          onOpenFilters={() => setFilterDialogOpen(true)}
                        />
                        <ActiveFilters
                          status={activeFilter}
                          locationLabel={locationChipLabel}
                          facets={facets}
                          tagOrder={tagOptions}
                          infoFilter={infoFilter}
                          loanFilter={loanFilter}
                          onRemoveStatus={() => setActiveFilter("all")}
                          onRemoveLocation={() => setLocationFilter({ kind: "all" })}
                          onRemoveTag={(tag) => handleTagFilterChange(tag, false)}
                          onRemoveRating={() => setRatingFilter("all")}
                          onRemoveInfo={() => setInfoFilter("all")}
                          onRemoveLoan={() => setLoanFilter("all")}
                        />
                        <div className="results-bar">
                          <p
                            className="results-count"
                            role="status"
                            aria-live="polite"
                            aria-atomic="true"
                          >
                            {resultsText}
                          </p>
                          {hasActiveFilters ? (
                            <button className="linklike results-clear" type="button" onClick={clearFilters}>
                              Effacer les filtres
                            </button>
                          ) : null}
                        </div>
                      </>
                    ) : (
                      <MobileListSummary
                        query={query}
                        status={activeFilter}
                        facets={facets}
                        tagOrder={tagOptions}
                        locationLabel={locationChipLabel}
                        infoFilter={infoFilter}
                        loanFilter={loanFilter}
                        visibleCount={visibleBooks.length}
                        canClearFilters={hasActiveFilters}
                        onRemoveQuery={() => setQuery("")}
                        onRemoveStatus={() => setActiveFilter("all")}
                        onRemoveTag={(tag) => handleTagFilterChange(tag, false)}
                        onRemoveRating={() => setRatingFilter("all")}
                        onRemoveLocation={() => setLocationFilter({ kind: "all" })}
                        onRemoveInfo={() => setInfoFilter("all")}
                        onRemoveLoan={() => setLoanFilter("all")}
                        onClearFilters={clearFilters}
                      />
                    )}

                    <div
                      className="library-panel"
                      id="library-panel"
                      role="region"
                      aria-label="Livres filtrés"
                    >
                      {visibleBooks.length > 0 ? (
                        isMobile ? (
                          mobileView === "list" ? (
                            <MobileBookList
                              books={visibleBooks}
                              loans={activeLoans}
                              onOpen={handleOpenPanel}
                              onStatusChange={handleStatusFromList}
                            />
                          ) : (
                            bookGrid
                          )
                        ) : (
                          view === "list" ? (
                            <BookTable
                              books={visibleBooks}
                              locationLabel={bookLocationLabel}
                              loans={activeLoans}
                              sort={sort}
                              onSort={setSort}
                              onOpen={handleOpenPanel}
                              onStatusChange={handleStatusFromList}
                            />
                          ) : (
                            bookGrid
                          )
                        )
                      ) : hasFacetFilters ? (
                        <EmptyState
                          icon="i-filter"
                          title={
                            searchActive
                              ? "Aucun livre ne correspond à cette recherche et à ces filtres."
                              : "Aucun livre ne correspond à ces filtres."
                          }
                          text={
                            searchActive
                              ? `Votre recherche ${quote(query.trim())} ne trouve aucun livre avec les filtres actifs. Essayez d’élargir les filtres ou de modifier la recherche.`
                              : "Retirez un filtre ou choisissez une autre combinaison pour retrouver des livres."
                          }
                          actions={
                            <>
                              <button className="btn btn--primary" type="button" onClick={clearFilters}>
                                Effacer les filtres
                              </button>
                              {searchActive ? (
                                <button
                                  className="btn btn--secondary"
                                  type="button"
                                  onClick={clearSearchAndFocus}
                                >
                                  Effacer la recherche
                                </button>
                              ) : null}
                            </>
                          }
                        />
                      ) : locationFilter.kind !== "all" ? (
                        <EmptyState
                          icon="i-pin"
                          title={
                            locationFilter.kind === "unlocated"
                              ? "Aucun livre non rangé."
                              : "Aucun livre dans cet emplacement."
                          }
                          text={
                            activeFilter !== "all" || searchActive
                              ? `Aucun livre ne correspond à ce filtre d’emplacement avec ${
                                  [
                                    activeFilter !== "all" ? `le statut ${quote(FILTERS[activeFilter].tabLabel)}` : null,
                                    searchActive ? `la recherche ${quote(query.trim())}` : null,
                                  ].filter(Boolean).join(" et ")
                                }.`
                              : locationFilter.kind === "unlocated"
                                ? "Tous les livres ont un emplacement."
                                : "Aucun livre n’est rangé dans cet emplacement pour l’instant."
                          }
                          actions={
                            <>
                              <button
                                className="btn btn--primary"
                                type="button"
                                onClick={() => setLocationFilter({ kind: "all" })}
                              >
                                Voir tous les emplacements
                              </button>
                              {activeFilter !== "all" ? (
                                <button
                                  className="btn btn--secondary"
                                  type="button"
                                  onClick={() => setActiveFilter("all")}
                                >
                                  Voir tous les statuts
                                </button>
                              ) : null}
                              {searchActive ? (
                                <button
                                  className="btn btn--secondary"
                                  type="button"
                                  onClick={clearSearchAndFocus}
                                >
                                  Effacer la recherche
                                </button>
                              ) : null}
                            </>
                          }
                        />
                      ) : searchActive ? (
                        searchElsewhereCount > 0 ? (
                          <EmptyState
                            icon="i-search"
                            title={`Aucun résultat dans ${quote(FILTERS[activeFilter].tabLabel)}.`}
                            text={`${plural(searchElsewhereCount, "livre", "livres")} ${searchElsewhereCount > 1 ? "correspondent" : "correspond"} à votre recherche dans d’autres filtres de votre carnet.`}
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
                            text={`Votre recherche ${quote(query.trim())} ne correspond à aucun titre, auteur, ISBN, tag, description, bibliothèque, emplacement ou personne du prêt en cours de votre carnet. Vérifiez l’orthographe ou essayez un autre mot.`}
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
                                  onClick={() => openBookForm({ mode: "add" })}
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
                                onClick={() => openBookForm({ mode: "add" })}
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
          </div>
        </div>
      </main>

      <footer className="site-footer">
        <div className="wrap site-footer__inner">
          <p>Carnet de lecture. Chaque bibliothèque reste privée jusqu’à votre invitation.</p>
          <p>Couvertures : Open Library, Google Books et Bibliothèque nationale de France (Catalogue général).</p>
        </div>
      </footer>

      {isMobile ? (
        <MobileBottomNav
          canOpenAssistant={librariesState === "ready" && libraries.length > 0}
          invitationsCount={invitations.length}
          onOpenCarnet={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            document.getElementById("page-title")?.focus({ preventScroll: true });
          }}
          onOpenAssistant={handleOpenAssistant}
          onOpenSettings={() => setMobileSettingsOpen(true)}
        />
      ) : null}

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
        locationLabel={selectedLocationLabel}
        loans={selectedBookLoans}
        onClose={() => setPanelBookId(null)}
        returnFocusRef={panelTriggerRef}
        onEdit={(book) => openBookForm({ mode: "edit", bookId: book.id })}
        onRemove={(book) => setDeleteBookId(book.id)}
        onMove={(book) => setMovingBookId(book.id)}
        onOpenLoanDialog={handleOpenLoanDialog}
        onReturnLoan={handleReturnLoan}
        onDeleteLoan={handleRequestDeleteLoan}
        onRetrieveCover={handlePanelRetrieveCover}
        onRetrieveMissingInfo={handlePanelRetrieveMissingInfo}
        onUploadCover={handlePanelUploadCover}
        onLoadCoverMetadata={api.getCoverMetadata}
        onUpdateStatus={(id, status) => updateBookTracking(id, { status })}
        onUpdateRating={(id, rating) => updateBookTracking(id, { rating })}
        onUpdateReview={(id, review) => updateBookTracking(id, { review })}
      />

      <BookFormDialog
        open={formState !== null}
        mode={formState?.mode ?? "add"}
        book={editingBook}
        initialMetadata={formState?.mode === "add" ? (formState.prefill ?? null) : null}
        initialDraft={initialFormDraft}
        onDraftChange={handleBookFormDraftChange}
        libraries={libraries}
        defaultLibraryId={defaultLibraryId}
        existingBooks={books}
        locations={locations}
        onClose={closeBookForm}
        onCreate={handleCreate}
        onUpdate={handleUpdateFromForm}
        onSearchMetadata={(searchQuery: string): Promise<BookMetadata[]> =>
          api.searchMetadata(searchQuery)
        }
        onRetrieveCover={(isbn) => api.retrieveCover(isbn)}
        onUploadCover={(libraryId, image) => api.uploadCover(libraryId, image)}
        descriptionPhotoAvailable={descriptionPhotoAvailable}
        onExtractDescription={
          typeof api.readDescriptionPhoto === "function"
            ? (image) => {
                const contentType = image.type;
                if (!isAssistantImageContentType(contentType)) {
                  throw new Error("Format d'image non pris en charge.");
                }
                return api.readDescriptionPhoto(image, contentType);
              }
            : undefined
        }
      />

      <AssistantPanel
        open={assistantOpen}
        api={api}
        onClose={() => setAssistantOpen(false)}
        onOpenBook={handleAssistantOpenBook}
        onAddExternalBook={handleAssistantAddExternalBook}
        returnFocusRef={assistantTriggerRef}
        bottomNav={
          isMobile ? (
            <MobileBottomNav
              active="assistant"
              canOpenAssistant
              invitationsCount={invitations.length}
              onOpenCarnet={() => setAssistantOpen(false)}
              onOpenAssistant={() => undefined}
              onOpenSettings={() => {
                setAssistantOpen(false);
                setMobileSettingsOpen(true);
              }}
            />
          ) : undefined
        }
      />

      <LoanDialog
        open={loanForm !== null && loanFormBook !== null}
        bookTitle={loanFormBook?.title ?? ""}
        loan={loanFormLoan}
        today={loansToday}
        suggestions={loanNameSuggestions}
        onClose={() => setLoanForm(null)}
        onSubmit={handleLoanSubmit}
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

      <ConfirmDialog
        open={deletingLoanItem !== null}
        title="Supprimer ce prêt ?"
        body={
          deletingLoanItem
            ? `Le prêt de ${quote(deletingLoanBook?.title ?? "ce livre")} — ${
                deletingLoanItem.direction === "lent" ? "prêté à" : "emprunté à"
              } ${deletingLoanItem.counterparty} — sera définitivement retiré. Le livre n’est pas supprimé.`
            : ""
        }
        confirmLabel="Supprimer le prêt"
        danger
        onConfirm={handleConfirmDeleteLoan}
        onClose={() => setDeletingLoan(null)}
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

      <TagsDialog
        open={tagsDialogOpen}
        books={books}
        libraries={libraries}
        sheet={isMobile}
        onApply={handleTagAction}
        onClose={() => setTagsDialogOpen(false)}
      />

      <MembersDialog
        open={membersDialogOpen}
        libraries={libraries}
        currentUserId={user.id}
        api={api}
        sheet={isMobile}
        onManageLibrary={(library) => {
          setMembersDialogOpen(false);
          setShareLibraryId(library.id);
        }}
        onClose={() => setMembersDialogOpen(false)}
      />

      <FilterDialog
        open={filterDialogOpen}
        status={activeFilter}
        statusCounts={counts}
        onStatusChange={setActiveFilter}
        libraries={locationLibraries}
        locations={locations}
        locationScopeBooks={locationScopeBooks}
        locationFilter={locationFilter}
        onLocationChange={setLocationFilter}
        facets={facets}
        tagOptions={tagOptions}
        tagCounts={tagCounts}
        ratingCounts={ratingCounts}
        infoFilter={infoFilter}
        infoCounts={infoCounts}
        loanFilter={loanFilter}
        loanCounts={loanCounts}
        visibleCount={visibleBooks.length}
        canClearFilters={hasActiveFilters}
        onTagChange={handleTagFilterChange}
        onRatingChange={setRatingFilter}
        onInfoChange={setInfoFilter}
        onLoanChange={setLoanFilter}
        onClearFilters={clearFilters}
        onClose={() => setFilterDialogOpen(false)}
      />

      <LocationManagerDialog
        open={locationManagerOpen}
        libraries={locationLibraries}
        locations={locations}
        books={books}
        onClose={() => setLocationManagerOpen(false)}
        onNewBuilding={(libraryId) =>
          setLocationNameForm({
            mode: "add",
            libraryId,
            parentId: null,
            level: "building",
          })
        }
        onAddChild={(parent) => {
          const level = locationLevelForParent(parent);
          if (level) {
            setLocationNameForm({
              mode: "add",
              libraryId: parent.libraryId,
              parentId: parent.id,
              level,
            });
          }
        }}
        onRename={(location) => setLocationNameForm({ mode: "rename", locationId: location.id })}
        onDelete={(location) => setDeleteLocationId(location.id)}
        onShowUnlocated={showUnlocatedBooksFromManager}
      />

      <LocationNameDialog
        open={locationNameForm !== null}
        title={locationNameTitle}
        hint={locationNameHint}
        initialName={locationNameInitial}
        submitLabel={locationNameSubmitLabel}
        onClose={() => setLocationNameForm(null)}
        onSubmit={handleLocationNameSubmit}
      />

      <ConfirmDialog
        open={deletingLocation !== null}
        title={`Supprimer ${quote(deletingLocation?.name ?? "cet emplacement")} ?`}
        body={deletingLocationBody}
        confirmLabel="Supprimer"
        danger
        onConfirm={handleDeleteLocation}
        onClose={() => setDeleteLocationId(null)}
      />

      <MoveBookDialog
        open={movingBook !== null}
        book={movingBook}
        libraryName={
          movingBook === null ? "" : (libraryDisplayNames.get(movingBook.libraryId) ?? "")
        }
        locations={
          movingBook === null
            ? []
            : locations.filter((location) => location.libraryId === movingBook.libraryId)
        }
        books={
          movingBook === null
            ? []
            : books.filter((book) => book.libraryId === movingBook.libraryId)
        }
        onClose={() => setMovingBookId(null)}
        onMove={handleMoveBook}
      />

      <LibrariesDialog
        open={librariesDialogOpen}
        libraries={libraries}
        sheet={isMobile}
        onCreate={() => {
          setLibrariesDialogOpen(false);
          setLibraryForm({ mode: "create" });
        }}
        onRename={(library) => {
          setLibrariesDialogOpen(false);
          setLibraryForm({ mode: "edit", libraryId: library.id });
        }}
        onDelete={(library) => {
          setLibrariesDialogOpen(false);
          setDeleteLibraryId(library.id);
        }}
        onShare={(library) => {
          setLibrariesDialogOpen(false);
          setShareLibraryId(library.id);
        }}
        onSetDefault={(library) => void handleSetDefaultLibrary(library)}
        onClose={() => setLibrariesDialogOpen(false)}
      />

      {isMobile ? (
        <>
          <MobileControlsDialog
            open={mobileControlsOpen}
            query={query}
            onQueryChange={setQuery}
            status={activeFilter}
            statusCounts={counts}
            onStatusChange={setActiveFilter}
            facets={facets}
            tagOptions={tagOptions}
            tagCounts={tagCounts}
            ratingCounts={ratingCounts}
            infoFilter={infoFilter}
            infoCounts={infoCounts}
            loanFilter={loanFilter}
            loanCounts={loanCounts}
            libraries={locationLibraries}
            locations={locations}
            locationScopeBooks={locationScopeBooks}
            locationFilter={locationFilter}
            onLocationChange={setLocationFilter}
            sort={sort}
            onSortChange={setSort}
            view={mobileView}
            onViewChange={setMobileView}
            visibleCount={visibleBooks.length}
            canClearFilters={hasActiveFilters}
            onTagChange={handleTagFilterChange}
            onRatingChange={setRatingFilter}
            onInfoChange={setInfoFilter}
            onLoanChange={setLoanFilter}
            onClearFilters={clearFilters}
            onClose={() => setMobileControlsOpen(false)}
          />
          <MobileSettingsDialog
            open={mobileSettingsOpen}
            user={user}
            invitations={invitations}
            invitationBusyId={invitationBusyId}
            onAcceptInvitation={handleAcceptInvitation}
            onDeclineInvitation={handleDeclineInvitation}
            canManageLibraries={librariesState === "ready"}
            onManageLibraries={() => {
              setMobileSettingsOpen(false);
              setLibrariesDialogOpen(true);
            }}
            canManageLocations={hasLibraries && loadState === "ready"}
            onManageLocations={() => {
              setMobileSettingsOpen(false);
              setLocationManagerOpen(true);
            }}
            canOpenTags={librariesState === "ready"}
            onOpenTags={() => {
              setMobileSettingsOpen(false);
              setTagsDialogOpen(true);
            }}
            canOpenMembers={librariesState === "ready" && libraries.length > 0}
            onOpenMembers={() => {
              setMobileSettingsOpen(false);
              setMembersDialogOpen(true);
            }}
            installPrompt={installPrompt}
            appInstalled={appInstalled}
            onInstallPromptConsumed={onInstallPromptConsumed}
            loggingOut={loggingOut}
            onLogout={handleLogout}
            onClose={() => setMobileSettingsOpen(false)}
            bottomNav={
              <MobileBottomNav
                active="settings"
                canOpenAssistant={librariesState === "ready" && libraries.length > 0}
                invitationsCount={invitations.length}
                onOpenCarnet={() => setMobileSettingsOpen(false)}
                onOpenAssistant={(trigger) => {
                  setMobileSettingsOpen(false);
                  handleOpenAssistant(trigger);
                }}
                onOpenSettings={() => undefined}
              />
            }
          />
        </>
      ) : null}

      {!isMobile ? (
        <MobileSettingsDialog
          open={desktopSettingsOpen}
          user={user}
          invitations={invitations}
          invitationBusyId={invitationBusyId}
          onAcceptInvitation={handleAcceptInvitation}
          onDeclineInvitation={handleDeclineInvitation}
          canManageLibraries={librariesState === "ready"}
          onManageLibraries={() => {
            setDesktopSettingsOpen(false);
            setLibrariesDialogOpen(true);
          }}
          canManageLocations={hasLibraries && loadState === "ready"}
          onManageLocations={() => {
            setDesktopSettingsOpen(false);
            setLocationManagerOpen(true);
          }}
          canOpenTags={librariesState === "ready"}
          onOpenTags={() => {
            setDesktopSettingsOpen(false);
            setTagsDialogOpen(true);
          }}
          canOpenMembers={librariesState === "ready" && libraries.length > 0}
          onOpenMembers={() => {
            setDesktopSettingsOpen(false);
            setMembersDialogOpen(true);
          }}
          installPrompt={installPrompt}
          appInstalled={appInstalled}
          onInstallPromptConsumed={onInstallPromptConsumed}
          loggingOut={loggingOut}
          onLogout={handleLogout}
          onClose={() => setDesktopSettingsOpen(false)}
        />
      ) : null}
    </div>
  );
}
