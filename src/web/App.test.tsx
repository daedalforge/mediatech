// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBook as createDomainBook, updateBook as updateDomainBook } from "../domain/library.js";
import {
  createLoan as createDomainLoan,
  returnLoan as returnDomainLoan,
  updateLoan as updateDomainLoan,
  withLoanState,
} from "../domain/loans.js";
import type { Book, Loan, LoanView, Location, User } from "../domain/types.js";
import { locationSubtreeIds } from "../domain/locations.js";
import { coverUrlForIsbn } from "../shared/covers.js";
import { LIST_PREFERENCES_KEY } from "./list-query.js";
import { themeStorageKey } from "./themes.js";
import type {
  BookMetadata,
  CreateBookPayload,
  CreateLoanPayload,
  CreateLibraryPayload,
  CreateLocationPayload,
  InvitationForUser,
  LibraryInvitation,
  LibraryMember,
  LibraryMembersResponse,
  LibrarySummary,
  LoginPayload,
  RegisterPayload,
  ThemePreferencesPayload,
  UpdateBookPayload,
  UpdateLoanPayload,
  UpdateLibraryPayload,
  UpdateLocationPayload,
} from "../shared/api.js";
import { App } from "./App.js";
import type { LibraryApi } from "./api.js";

vi.mock("./description-image.js", () => ({
  prepareDescriptionImage: async (file: File) => file,
}));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(cleanup);

function selectedTags(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll(".tag-chip .tag__text")).map(
    (element) => element.textContent ?? "",
  );
}

function statusGroup(): HTMLElement {
  const rail = screen.getByRole("complementary", { name: "Filtres" });
  return within(rail).getByRole("group", { name: "Statut" });
}

const TODAY = "2026-12-25";

const USER: User = {
  id: "u1",
  displayName: "Albert Camus",
  email: "albert@exemple.fr",
  createdAt: "2026-12-26T10:00:00.000Z",
};

const LIBRARY: LibrarySummary = {
  id: "l1",
  ownerId: "u1",
  name: "Mon carnet",
  createdAt: "2026-12-26T10:00:00.000Z",
  role: "owner",
  ownerName: "Albert Camus",
  isDefault: true,
};

const BD_LIBRARY: LibrarySummary = {
  id: "l2",
  ownerId: "u1",
  name: "BD",
  createdAt: "2026-12-26T10:01:00.000Z",
  role: "owner",
  ownerName: "Albert Camus",
  isDefault: false,
};

const SHARED_LIBRARY: LibrarySummary = {
  id: "l3",
  ownerId: "u9",
  name: "Romans de Camille",
  createdAt: "2026-12-26T10:02:00.000Z",
  role: "member",
  ownerName: "Camille Claudel",
  isDefault: false,
};

const OWNER_MEMBER: LibraryMember = {
  userId: "u1",
  displayName: "Albert Camus",
  role: "owner",
  joinedAt: TODAY,
};

const CAMILLE_MEMBER: LibraryMember = {
  userId: "u2",
  displayName: "Camille Claudel",
  role: "member",
  joinedAt: TODAY,
};

const LOCATIONS: readonly Location[] = [
  {
    id: "loc-maison",
    libraryId: "l1",
    parentId: null,
    level: "building",
    name: "Maison",
    createdAt: TODAY,
  },
  {
    id: "loc-salon",
    libraryId: "l1",
    parentId: "loc-maison",
    level: "room",
    name: "Salon",
    createdAt: TODAY,
  },
  {
    id: "loc-etagere-a",
    libraryId: "l1",
    parentId: "loc-salon",
    level: "shelf",
    name: "Étagère A",
    createdAt: TODAY,
  },
  {
    id: "loc-etagere-b",
    libraryId: "l1",
    parentId: "loc-salon",
    level: "shelf",
    name: "Étagère B",
    createdAt: TODAY,
  },
  {
    id: "loc-bureau",
    libraryId: "l1",
    parentId: "loc-maison",
    level: "room",
    name: "Bureau",
    createdAt: TODAY,
  },
  {
    id: "loc-bureau-pro",
    libraryId: "l1",
    parentId: null,
    level: "building",
    name: "Bureau pro",
    createdAt: TODAY,
  },
  {
    id: "loc-open-space",
    libraryId: "l1",
    parentId: "loc-bureau-pro",
    level: "room",
    name: "Open space",
    createdAt: TODAY,
  },
  {
    id: "loc-etagere-1",
    libraryId: "l1",
    parentId: "loc-open-space",
    level: "shelf",
    name: "Étagère 1",
    createdAt: TODAY,
  },
];

const PENDING_INVITATION: LibraryInvitation = {
  id: "inv-1",
  libraryId: "l1",
  email: "paul@exemple.fr",
  createdAt: TODAY,
};

const INCOMING_INVITATION: InvitationForUser = {
  id: "inv-a",
  libraryId: "l3",
  libraryName: "Les classiques de Camille",
  ownerName: "Camille Claudel",
  createdAt: TODAY,
};

const INCOMING_POETRY_INVITATION: InvitationForUser = {
  id: "inv-b",
  libraryId: "l4",
  libraryName: "Poésie",
  ownerName: "Daniel Pennac",
  createdAt: TODAY,
};

const DUNE = createDomainBook(
  {
    id: "b1",
    libraryId: "l1",
    title: "Dune",
    author: "Frank Herbert",
    status: "read",
    rating: 5,
    review: "Relu avec plaisir.",
    isbn: "9782266307307",
    description: "Sur Arrakis, planète désertique et source de l’Épice.",
    tags: ["roman", "science-fiction", "aventure"],
    cover: "https://exemple.test/dune.jpg",
  },
  "2024-02-14",
);

const PESTE = createDomainBook(
  {
    id: "b2",
    libraryId: "l1",
    title: "La Peste",
    author: "Albert Camus",
    status: "to-read",
    isbn: "9782070360420",
    description: "Une épidémie à Oran.",
    tags: ["roman", "classique"],
  },
  "2025-01-08",
);

const HOBBIT = createDomainBook(
  {
    id: "b3",
    libraryId: "l1",
    title: "Le Hobbit",
    author: "J.R.R. Tolkien",
    status: "reading",
    description: "Bilbo Sacquet part vers un trésor gardé par un dragon.",
    tags: ["roman", "fantasy"],
  },
  "2025-11-02",
);

const HOBBIT_BD: Book = { ...HOBBIT, id: "b4", libraryId: "l2" };

const ASTERIX = createDomainBook(
  {
    id: "b5",
    libraryId: "l1",
    title: "Astérix",
    author: "René Goscinny",
    status: "to-read",
    rating: 4,
    tags: ["bd", "aventure", "humour"],
  },
  "2025-03-01",
);
const LOAN_DUNE: LoanView = {
  id: "loan-dune",
  bookId: DUNE.id,
  direction: "lent",
  counterparty: "Marie",
  loanedOn: "2026-12-01",
  dueOn: "2026-12-31",
  returnedOn: null,
  state: "active",
};
const LOAN_PESTE: LoanView = {
  id: "loan-peste",
  bookId: PESTE.id,
  direction: "borrowed",
  counterparty: "Paul",
  loanedOn: "2026-12-01",
  dueOn: "2026-12-20",
  returnedOn: null,
  state: "overdue",
};
const DUNE_AT_A: Book = { ...DUNE, locationId: "loc-etagere-a" };
const PESTE_AT_SALON: Book = { ...PESTE, locationId: "loc-salon" };
const HOBBIT_AT_BUREAU: Book = { ...HOBBIT, locationId: "loc-bureau-pro" };

const METADATA_1984: BookMetadata = {
  title: "1984",
  author: "George Orwell",
  isbn: "9782070368228",
  description: "Un monde surveillé par Big Brother.",
  tags: ["science-fiction", "dystopie"],
  cover: null,
};

interface FakeOptions {
  readonly searchResults?: readonly BookMetadata[];
  readonly failFirstBooks?: boolean;
  readonly failFirstLibraries?: boolean;
  readonly failFirstSession?: boolean;
  readonly failLogout?: boolean;
  readonly currentUser?: User | null;
  readonly libraries?: readonly LibrarySummary[];
  readonly members?: Readonly<Record<string, readonly LibraryMember[]>>;
  readonly pendingInvitations?: Readonly<Record<string, readonly LibraryInvitation[]>>;
  readonly invitations?: readonly InvitationForUser[];
  readonly locations?: Readonly<Record<string, readonly Location[]>>;
  readonly loans?: readonly LoanView[];
  readonly descriptionPhotoAvailable?: boolean;
  readonly descriptionText?: string;
}

function loanBase(loan: LoanView): Loan {
  return {
    id: loan.id,
    bookId: loan.bookId,
    direction: loan.direction,
    counterparty: loan.counterparty,
    loanedOn: loan.loanedOn,
    dueOn: loan.dueOn,
    returnedOn: loan.returnedOn,
  };
}

interface Calls {
  registers: RegisterPayload[];
  logins: LoginPayload[];
  logouts: number;
  libraryCreates: CreateLibraryPayload[];
  libraryUpdates: Array<{ id: string; payload: UpdateLibraryPayload }>;
  libraryDeletes: string[];
  defaultSets: string[];
  locationLists: string[];
  locationCreates: Array<{ libraryId: string; payload: CreateLocationPayload }>;
  locationUpdates: Array<{ libraryId: string; id: string; payload: UpdateLocationPayload }>;
  locationDeletes: Array<{ libraryId: string; id: string }>;
  memberLists: string[];
  memberInvites: Array<{ libraryId: string; email: string }>;
  invitationCancels: Array<{ libraryId: string; invitationId: string }>;
  memberRemovals: Array<{ libraryId: string; userId: string }>;
  leaves: string[];
  invitationAccepts: string[];
  invitationDeclines: string[];
  bookLists: string[];
  loanLists: string[];
  loanCreates: Array<{ libraryId: string; bookId: string; payload: CreateLoanPayload }>;
  loanUpdates: Array<{
    libraryId: string;
    bookId: string;
    loanId: string;
    payload: UpdateLoanPayload;
  }>;
  loanReturns: Array<{ libraryId: string; bookId: string; loanId: string }>;
  loanDeletes: Array<{ libraryId: string; bookId: string; loanId: string }>;
  coverRetrievals: string[];
  coverMetadataRequests: string[];
  coverUploads: Array<{ libraryId: string; name: string; type: string; size: number }>;
  creates: Array<{ libraryId: string; payload: CreateBookPayload }>;
  updates: Array<{ libraryId: string; id: string; payload: UpdateBookPayload }>;
  deletes: Array<{ libraryId: string; id: string }>;
  searches: string[];
  assistantQuestions: string[];
  descriptionPhotos: Array<{ name: string; type: string; size: number }>;
}

function createFakeApi(initial: readonly Book[], options: FakeOptions = {}) {
  let books = [...initial];
  let libraries = [...(options.libraries ?? [LIBRARY])];
  let sessionUser: User | null = options.currentUser === undefined ? USER : options.currentUser;
  let themePreferences: ThemePreferencesPayload = {
    activeThemeId: "carnet",
    customThemes: [],
  };
  let membersByLibrary: Record<string, LibraryMember[]> = Object.fromEntries(
    Object.entries(options.members ?? {}).map(([libraryId, members]) => [libraryId, [...members]]),
  );
  let pendingByLibrary: Record<string, LibraryInvitation[]> = Object.fromEntries(
    Object.entries(options.pendingInvitations ?? {}).map(([libraryId, invitations]) => [libraryId, [...invitations]]),
  );
  let incomingInvitations = [...(options.invitations ?? [])];
  let locationsByLibrary: Record<string, Location[]> = Object.fromEntries(
    Object.entries(options.locations ?? {}).map(([libraryId, entries]) => [libraryId, [...entries]]),
  );
  let loans: Loan[] = (options.loans ?? []).map(loanBase);
  let bookIdCounter = 0;
  let libraryIdCounter = 0;
  let invitationCounter = 0;
  let locationIdCounter = 0;
  let loanIdCounter = 0;
  let bookListAttempts = 0;
  let libraryListAttempts = 0;
  let sessionAttempts = 0;
  const calls: Calls = {
    registers: [],
    logins: [],
    logouts: 0,
    libraryCreates: [],
    libraryUpdates: [],
    libraryDeletes: [],
    defaultSets: [],
    locationLists: [],
    locationCreates: [],
    locationUpdates: [],
    locationDeletes: [],
    memberLists: [],
    memberInvites: [],
    invitationCancels: [],
    memberRemovals: [],
    leaves: [],
    invitationAccepts: [],
    invitationDeclines: [],
    bookLists: [],
    loanLists: [],
    loanCreates: [],
    loanUpdates: [],
    loanReturns: [],
    loanDeletes: [],
    coverRetrievals: [],
    coverMetadataRequests: [],
    coverUploads: [],
    creates: [],
    updates: [],
    deletes: [],
    searches: [],
    assistantQuestions: [],
    descriptionPhotos: [],
  };
  const api: LibraryApi = {
    getCurrentUser: async () => {
      sessionAttempts += 1;
      if (options.failFirstSession && sessionAttempts === 1) throw new Error("Serveur indisponible.");
      return sessionUser;
    },
    register: async (payload) => {
      calls.registers.push(payload);
      sessionUser = { ...USER, displayName: payload.displayName, email: payload.email };
      return sessionUser;
    },
    login: async (payload) => {
      calls.logins.push(payload);
      sessionUser = USER;
      return USER;
    },
    logout: async () => {
      calls.logouts += 1;
      if (options.failLogout) throw new Error("Déconnexion impossible.");
      sessionUser = null;
    },
    getThemePreferences: async () => themePreferences,
    updateThemePreferences: async (preferences) => {
      themePreferences = preferences;
      return preferences;
    },
    listLibraries: async () => {
      libraryListAttempts += 1;
      if (options.failFirstLibraries && libraryListAttempts === 1) {
        throw new Error("Serveur indisponible.");
      }
      return [...libraries];
    },
    createLibrary: async (payload) => {
      calls.libraryCreates.push(payload);
      const library: LibrarySummary = {
        id: `new-lib-${++libraryIdCounter}`,
        ownerId: sessionUser?.id ?? USER.id,
        name: payload.name.trim().replace(/\s+/g, " "),
        createdAt: TODAY,
        role: "owner",
        ownerName: sessionUser?.displayName ?? USER.displayName,
        isDefault: libraries.length === 0,
      };
      libraries = [...libraries, library];
      return library;
    },
    setDefaultLibrary: async (id) => {
      calls.defaultSets.push(id);
      if (!libraries.some((library) => library.id === id)) {
        throw new Error("Bibliothèque introuvable.");
      }
      libraries = libraries.map((library) => ({ ...library, isDefault: library.id === id }));
    },
    updateLibrary: async (id, payload) => {
      calls.libraryUpdates.push({ id, payload });
      const current = libraries.find((library) => library.id === id);
      if (!current) throw new Error("Bibliothèque introuvable.");
      const updated = { ...current, name: payload.name.trim().replace(/\s+/g, " ") };
      libraries = libraries.map((library) => (library.id === id ? updated : library));
      return updated;
    },
    deleteLibrary: async (id) => {
      calls.libraryDeletes.push(id);
      libraries = libraries.filter((library) => library.id !== id);
      books = books.filter((book) => book.libraryId !== id);
    },
    listLocations: async (libraryId) => {
      calls.locationLists.push(libraryId);
      return [...(locationsByLibrary[libraryId] ?? [])];
    },
    createLocation: async (libraryId, payload) => {
      calls.locationCreates.push({ libraryId, payload });
      const parent = payload.parentId
        ? (locationsByLibrary[libraryId] ?? []).find((location) => location.id === payload.parentId)
        : null;
      const level = parent ? (parent.level === "building" ? "room" : "shelf") : "building";
      const location: Location = {
        id: `loc-${++locationIdCounter}`,
        libraryId,
        parentId: payload.parentId ?? null,
        level,
        name: payload.name.trim().replace(/\s+/g, " "),
        createdAt: TODAY,
      };
      locationsByLibrary[libraryId] = [...(locationsByLibrary[libraryId] ?? []), location];
      return location;
    },
    updateLocation: async (libraryId, id, payload) => {
      calls.locationUpdates.push({ libraryId, id, payload });
      const current = (locationsByLibrary[libraryId] ?? []).find((location) => location.id === id);
      if (!current) throw new Error("Emplacement introuvable.");
      const updated = { ...current, name: payload.name.trim().replace(/\s+/g, " ") };
      locationsByLibrary[libraryId] = (locationsByLibrary[libraryId] ?? []).map((location) =>
        location.id === id ? updated : location,
      );
      return updated;
    },
    deleteLocation: async (libraryId, id) => {
      calls.locationDeletes.push({ libraryId, id });
      const entries = locationsByLibrary[libraryId] ?? [];
      const ids = locationSubtreeIds(entries, id);
      locationsByLibrary[libraryId] = entries.filter((location) => !ids.has(location.id));
      books = books.map((book) =>
        book.locationId !== null && ids.has(book.locationId) ? { ...book, locationId: null } : book,
      );
    },
    listLibraryMembers: async (libraryId) => {
      calls.memberLists.push(libraryId);
      const library = libraries.find((candidate) => candidate.id === libraryId);
      if (!library) throw new Error("Bibliothèque introuvable.");
      const existing = membersByLibrary[libraryId];
      const members: LibraryMember[] =
        existing && existing.length > 0
          ? existing
          : library.role === "owner"
            ? [
                {
                  userId: sessionUser?.id ?? USER.id,
                  displayName: sessionUser?.displayName ?? USER.displayName,
                  role: "owner",
                  joinedAt: library.createdAt,
                },
              ]
            : [
                {
                  userId: library.ownerId,
                  displayName: library.ownerName,
                  role: "owner",
                  joinedAt: library.createdAt,
                },
                {
                  userId: sessionUser?.id ?? USER.id,
                  displayName: sessionUser?.displayName ?? USER.displayName,
                  role: "member",
                  joinedAt: library.createdAt,
                },
              ];
      membersByLibrary[libraryId] = members;
      const response: LibraryMembersResponse = {
        members,
        invitations: library.role === "owner" ? pendingByLibrary[libraryId] ?? [] : [],
      };
      return response;
    },
    inviteMember: async (libraryId, payload) => {
      calls.memberInvites.push({ libraryId, email: payload.email });
      const invitation: LibraryInvitation = {
        id: `invite-${++invitationCounter}`,
        libraryId,
        email: payload.email.trim().toLowerCase(),
        createdAt: TODAY,
      };
      pendingByLibrary[libraryId] = [...(pendingByLibrary[libraryId] ?? []), invitation];
      return invitation;
    },
    cancelInvitation: async (libraryId, invitationId) => {
      calls.invitationCancels.push({ libraryId, invitationId });
      pendingByLibrary[libraryId] = (pendingByLibrary[libraryId] ?? []).filter(
        (invitation) => invitation.id !== invitationId,
      );
    },
    removeMember: async (libraryId, userId) => {
      calls.memberRemovals.push({ libraryId, userId });
      membersByLibrary[libraryId] = (membersByLibrary[libraryId] ?? []).filter(
        (member) => member.userId !== userId,
      );
    },
    leaveLibrary: async (libraryId) => {
      calls.leaves.push(libraryId);
      libraries = libraries.filter((library) => library.id !== libraryId);
    },
    listInvitations: async () => [...incomingInvitations],
    acceptInvitation: async (invitationId) => {
      calls.invitationAccepts.push(invitationId);
      const invitation = incomingInvitations.find((item) => item.id === invitationId);
      if (!invitation) throw new Error("Invitation introuvable.");
      incomingInvitations = incomingInvitations.filter((item) => item.id !== invitationId);
      libraries = [
        ...libraries,
        {
          id: invitation.libraryId,
          ownerId: `owner-${invitation.libraryId}`,
          name: invitation.libraryName,
          createdAt: TODAY,
          role: "member",
          ownerName: invitation.ownerName,
          isDefault: false,
        },
      ];
    },
    declineInvitation: async (invitationId) => {
      calls.invitationDeclines.push(invitationId);
      incomingInvitations = incomingInvitations.filter((item) => item.id !== invitationId);
    },
    listBooks: async (libraryId) => {
      bookListAttempts += 1;
      if (options.failFirstBooks && bookListAttempts === 1) {
        throw new Error("Serveur indisponible.");
      }
      calls.bookLists.push(libraryId);
      return books.filter((book) => book.libraryId === libraryId);
    },
    listLoans: async (libraryId) => {
      calls.loanLists.push(libraryId);
      return {
        today: TODAY,
        loans: loans
          .filter((loan) =>
            books.some((book) => book.id === loan.bookId && book.libraryId === libraryId),
          )
          .map((loan) => withLoanState(loan, TODAY)),
      };
    },
    createLoan: async (libraryId, bookId, payload) => {
      calls.loanCreates.push({ libraryId, bookId, payload });
      if (!books.some((book) => book.id === bookId && book.libraryId === libraryId)) {
        throw new Error("Livre introuvable.");
      }
      if (loans.some((loan) => loan.bookId === bookId && loan.returnedOn === null)) {
        throw new Error("Ce livre a déjà un prêt en cours.");
      }
      const loan = createDomainLoan(
        {
          id: `loan-${++loanIdCounter}`,
          bookId,
          direction: payload.direction,
          counterparty: payload.counterparty,
          loanedOn: payload.loanedOn,
          dueOn: payload.dueOn,
        },
        TODAY,
      );
      loans = [...loans, loan];
      return withLoanState(loan, TODAY);
    },
    updateLoan: async (libraryId, bookId, loanId, payload) => {
      calls.loanUpdates.push({ libraryId, bookId, loanId, payload });
      const existing = loans.find((loan) => loan.id === loanId && loan.bookId === bookId);
      if (!existing || !books.some((book) => book.id === bookId && book.libraryId === libraryId)) {
        throw new Error("Prêt introuvable.");
      }
      const updated = updateDomainLoan(existing, payload);
      loans = loans.map((loan) => (loan.id === loanId ? updated : loan));
      return withLoanState(updated, TODAY);
    },
    returnLoan: async (libraryId, bookId, loanId) => {
      calls.loanReturns.push({ libraryId, bookId, loanId });
      const existing = loans.find((loan) => loan.id === loanId && loan.bookId === bookId);
      if (!existing || !books.some((book) => book.id === bookId && book.libraryId === libraryId)) {
        throw new Error("Prêt introuvable.");
      }
      if (existing.returnedOn !== null) throw new Error("Ce prêt est déjà rendu.");
      const returned = returnDomainLoan(existing, TODAY);
      loans = loans.map((loan) => (loan.id === loanId ? returned : loan));
      return withLoanState(returned, TODAY);
    },
    deleteLoan: async (libraryId, bookId, loanId) => {
      calls.loanDeletes.push({ libraryId, bookId, loanId });
      if (
        !loans.some((loan) => loan.id === loanId && loan.bookId === bookId) ||
        !books.some((book) => book.id === bookId && book.libraryId === libraryId)
      ) {
        throw new Error("Prêt introuvable.");
      }
      loans = loans.filter((loan) => loan.id !== loanId);
    },
    retrieveCover: async (isbn) => {
      calls.coverRetrievals.push(isbn);
      const cover = coverUrlForIsbn(isbn);
      if (!cover) throw new Error("ISBN invalide.");
      return { cover };
    },
    getCoverMetadata: async (isbn) => {
      calls.coverMetadataRequests.push(isbn);
      return { source: "openlibrary", fetchedAt: "2026-12-26T10:00:00.000Z" };
    },
    uploadCover: async (libraryId, image) => {
      calls.coverUploads.push({
        libraryId,
        name: image instanceof File ? image.name : "",
        type: image.type,
        size: image.size,
      });
      return { cover: `/api/covers/uploads/upload-${calls.coverUploads.length}` };
    },
    createBook: async (libraryId, payload) => {
      calls.creates.push({ libraryId, payload });
      const id = `new-${++bookIdCounter}`;
      const book = createDomainBook(
        { ...payload, id, libraryId },
        TODAY,
      );
      books = [book, ...books];
      return book;
    },
    updateBook: async (libraryId, id, payload) => {
      calls.updates.push({ libraryId, id, payload });
      const current = books.find((book) => book.id === id && book.libraryId === libraryId);
      if (!current) throw new Error("Livre introuvable.");
      const updated = updateDomainBook(current, payload, TODAY);
      books = books.map((book) => (book.id === id ? updated : book));
      return updated;
    },
    deleteBook: async (libraryId, id) => {
      calls.deletes.push({ libraryId, id });
      if (!books.some((book) => book.id === id && book.libraryId === libraryId)) {
        throw new Error("Livre introuvable.");
      }
      books = books.filter((book) => book.id !== id);
      loans = loans.filter((loan) => loan.bookId !== id);
    },
    searchMetadata: async (query) => {
      calls.searches.push(query);
      return [...(options.searchResults ?? [])];
    },
    askAssistant: async (question) => {
      calls.assistantQuestions.push(question);
      return {
        answer: `Réponse à « ${question} ».`,
        books: [],
        externalBooks: [],
        generatedBy: "local" as const,
        scope: { libraryCount: libraries.length, bookCount: books.length },
      };
    },
    getAssistantTranscription: async () => ({ available: false }),
    transcribeAssistantAudio: async () => ({ text: "" }),
    getAssistantVision: async () => ({ available: options.descriptionPhotoAvailable ?? false }),
    readDescriptionPhoto: async (image, contentType) => {
      calls.descriptionPhotos.push({
        name: image instanceof File ? image.name : "",
        type: contentType,
        size: image.size,
      });
      return { text: options.descriptionText ?? "Description lue sur la photo." };
    },
  };
  return { api, calls };
}

async function openPanel(user: ReturnType<typeof userEvent.setup>, title: string, author: string) {
  await user.click(screen.getByRole("button", { name: `Ouvrir la fiche de ${title}, de ${author}` }));
  return screen.findByRole("dialog", { name: title });
}

async function openLibraries(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
  return screen.findByRole("dialog", { name: "Bibliothèques" });
}

describe("App — session et bibliothèques", () => {
  it("charge la session, les bibliothèques puis les livres", async () => {
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    let releaseBooks: (books: Book[]) => void = () => {};
    const booksPromise = new Promise<Book[]>((resolve) => {
      releaseBooks = resolve;
    });
    fake.api.listBooks = () => booksPromise;
    render(<App api={fake.api} />);
    expect(await screen.findByText("Chargement des livres…")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    releaseBooks([HOBBIT, PESTE, DUNE]);

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByText("3 livres · 1 en cours · 1 lu")).toBeInTheDocument();
    const statuses = statusGroup();
    expect(within(statuses).getByRole("radio", { name: /Tous/ })).toBeChecked();
    expect(
      within(statuses).getByRole("radio", { name: /À lire/ }).closest("label"),
    ).toHaveTextContent("1");
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bibliothèques" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Se déconnecter" })).toBeEnabled();
  });

  it("affiche l'écran de connexion sans session puis charge le carnet après connexion", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], { currentUser: null });
    render(<App api={fake.api} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Se connecter" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Adresse e-mail"), "albert@exemple.fr");
    await user.type(screen.getByLabelText("Mot de passe"), "mot-de-passe-solide");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(fake.calls.logins).toEqual([
      { email: "albert@exemple.fr", password: "mot-de-passe-solide" },
    ]);
  });

  it("affiche une erreur de session et permet de réessayer", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], { failFirstSession: true });
    render(<App api={fake.api} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Connexion impossible" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Serveur indisponible.");
    await user.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
  });

  it("déconnecte l'utilisateur et revient à la connexion", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { level: 1, name: "Mon carnet" });
    await user.click(screen.getByRole("button", { name: "Se déconnecter" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Se connecter" })).toBeInTheDocument();
    expect(fake.calls.logouts).toBe(1);
  });

  it("reste connecté et signale l'échec de déconnexion", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], { failLogout: true });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { level: 1, name: "Mon carnet" });
    await user.click(screen.getByRole("button", { name: "Se déconnecter" }));
    await waitFor(() =>
      expect(document.querySelector(".toast--error")).toHaveTextContent("Déconnexion impossible."),
    );
    expect(screen.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Se déconnecter" })).toBeEnabled();
  });

  it("affiche une erreur de chargement des bibliothèques et permet de réessayer", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], { failFirstLibraries: true });
    render(<App api={fake.api} />);
    expect(
      await screen.findByRole("heading", { name: "Impossible de charger vos bibliothèques." }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
  });

  it("propose de créer une première bibliothèque puis l'affiche", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([], { libraries: [] });
    render(<App api={fake.api} />);
    expect(
      await screen.findByRole("heading", { name: "Créez votre première bibliothèque." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Mes bibliothèques" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ajouter un livre" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Nouvelle bibliothèque" }));
    const dialog = await screen.findByRole("dialog", { name: "Nouvelle bibliothèque" });
    await user.type(within(dialog).getByLabelText("Nom de la bibliothèque"), "Romans");
    await user.click(within(dialog).getByRole("button", { name: "Créer la bibliothèque" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Commencez votre carnet." }),
    ).toBeInTheDocument();
    expect(fake.calls.libraryCreates).toEqual([{ name: "Romans" }]);
  });

  it("affiche ensemble les livres de toutes les bibliothèques accessibles", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, HOBBIT_BD], { libraries: [LIBRARY, BD_LIBRARY] });
    render(<App api={fake.api} />);
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    expect(fake.calls.bookLists).toEqual(["l1", "l2"]);

    const rail = screen.getByRole("complementary", { name: "Filtres" });
    await user.click(within(rail).getByRole("radio", { name: /^BD,/ }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    // La bibliothèque filtre comme un emplacement racine, sans recharger les livres.
    expect(fake.calls.bookLists).toEqual(["l1", "l2"]);

    await user.click(screen.getByRole("button", { name: "Gérer les emplacements" }));
    const manager = await screen.findByRole("dialog", { name: "Gérer les emplacements" });
    expect(within(manager).getByText("Mon carnet", { exact: true })).toBeInTheDocument();
    expect(within(manager).getByText("BD", { exact: true })).toBeInTheDocument();
    expect(
      within(manager).getByRole("button", { name: "Ajouter un bâtiment dans BD" }),
    ).toBeInTheDocument();
    await user.click(within(manager).getAllByRole("button", { name: "Fermer" })[0]!);
  });

  it("présélectionne la bibliothèque par défaut pour l'ajout", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, HOBBIT_BD], {
      libraries: [
        { ...LIBRARY, isDefault: false },
        { ...BD_LIBRARY, isDefault: true },
      ],
    });
    render(<App api={fake.api} />);
    expect(await screen.findByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(fake.calls.bookLists).toEqual(["l1", "l2"]);

    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    expect(within(dialog).getByLabelText("Bibliothèque")).toHaveValue("l2");
    await user.type(within(dialog).getByLabelText("Titre"), "Nouveau livre");
    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    await waitFor(() =>
      expect(fake.calls.creates).toEqual([
        expect.objectContaining({ libraryId: "l2", payload: expect.objectContaining({ title: "Nouveau livre" }) }),
      ]),
    );
  });

  it("définit la bibliothèque proposée par défaut depuis le dialogue Bibliothèques", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, HOBBIT_BD], { libraries: [LIBRARY, BD_LIBRARY] });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    const dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    expect(within(dialog).getAllByText("Par défaut")).toHaveLength(1);
    expect(
      within(dialog).queryByRole("button", { name: "Définir par défaut : Mon carnet" }),
    ).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Définir par défaut : BD" }));
    await waitFor(() =>
      expect(document.querySelector(".toast")).toHaveTextContent(
        "sera proposée pour les prochains ajouts",
      ),
    );
    expect(fake.calls.defaultSets).toEqual(["l2"]);
    expect(
      within(dialog).getByRole("button", { name: "Définir par défaut : Mon carnet" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Définir par défaut : BD" }),
    ).not.toBeInTheDocument();
  });

  it("signale un échec quand la bibliothèque par défaut n'est pas enregistrée", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, HOBBIT_BD], { libraries: [LIBRARY, BD_LIBRARY] });
    fake.api.setDefaultLibrary = async () => {
      throw new Error("Enregistrement impossible.");
    };
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    const dialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(dialog).getByRole("button", { name: "Définir par défaut : BD" }));
    await waitFor(() =>
      expect(document.querySelector(".toast--error")).toHaveTextContent(
        "Enregistrement impossible.",
      ),
    );
    expect(
      within(dialog).getByRole("button", { name: "Définir par défaut : BD" }),
    ).toBeInTheDocument();
    expect(within(dialog).getAllByText("Par défaut")).toHaveLength(1);
  });

  it("crée, renomme et supprime une bibliothèque", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    let librariesDialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(librariesDialog).getByRole("button", { name: "Nouvelle bibliothèque" }));
    let dialog = await screen.findByRole("dialog", { name: "Nouvelle bibliothèque" });
    await user.click(within(dialog).getByRole("button", { name: "Créer la bibliothèque" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Le nom de la bibliothèque est obligatoire.",
    );
    expect(fake.calls.libraryCreates).toHaveLength(0);
    await user.type(within(dialog).getByLabelText("Nom de la bibliothèque"), "  Mes   classiques ");
    await user.click(within(dialog).getByRole("button", { name: "Créer la bibliothèque" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nouvelle bibliothèque" })).not.toBeInTheDocument());
    expect(fake.calls.libraryCreates).toEqual([{ name: "Mes   classiques" }]);

    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    librariesDialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    expect(within(librariesDialog).getByText("Mes classiques")).toBeInTheDocument();
    await user.click(
      within(librariesDialog).getByRole("button", { name: "Renommer Mes classiques" }),
    );
    dialog = await screen.findByRole("dialog", { name: "Renommer la bibliothèque" });
    const nameInput = within(dialog).getByLabelText("Nom de la bibliothèque");
    expect(nameInput).toHaveValue("Mes classiques");
    await user.clear(nameInput);
    await user.type(nameInput, "Classiques");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Renommer la bibliothèque" })).not.toBeInTheDocument(),
    );
    expect(fake.calls.libraryUpdates).toEqual([
      { id: "new-lib-1", payload: { name: "Classiques" } },
    ]);

    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    librariesDialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    expect(within(librariesDialog).getByText("Classiques")).toBeInTheDocument();
    await user.click(
      within(librariesDialog).getByRole("button", { name: "Supprimer Classiques" }),
    );
    const confirm = await screen.findByRole("dialog", { name: /Supprimer/ });
    await user.click(within(confirm).getByRole("button", { name: "Supprimer la bibliothèque" }));
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(fake.calls.libraryDeletes).toEqual(["new-lib-1"]);
    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    librariesDialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    expect(within(librariesDialog).queryByText("Classiques")).not.toBeInTheDocument();
  });

  it("garde le dialogue de bibliothèque ouvert si le serveur refuse", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    fake.api.createLibrary = async () => {
      throw new Error("Vous avez déjà une bibliothèque avec ce nom.");
    };
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    const librariesDialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(within(librariesDialog).getByRole("button", { name: "Nouvelle bibliothèque" }));
    const dialog = await screen.findByRole("dialog", { name: "Nouvelle bibliothèque" });
    await user.type(within(dialog).getByLabelText("Nom de la bibliothèque"), "Mon carnet");
    await user.click(within(dialog).getByRole("button", { name: "Créer la bibliothèque" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Vous avez déjà une bibliothèque avec ce nom.",
    );
    expect(screen.getByRole("dialog", { name: "Nouvelle bibliothèque" })).toBeInTheDocument();
  });

  it("supprime la dernière bibliothèque et revient à l'état vide", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    const librariesDialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(
      within(librariesDialog).getByRole("button", { name: "Supprimer Mon carnet" }),
    );
    const confirm = await screen.findByRole("dialog", { name: /Supprimer/ });
    expect(confirm).toHaveAccessibleName(/Supprimer.*Mon carnet/);
    await user.click(within(confirm).getByRole("button", { name: "Supprimer la bibliothèque" }));
    expect(
      await screen.findByRole("heading", { name: "Créez votre première bibliothèque." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Mes bibliothèques" })).toBeInTheDocument();
  });

  it("bascule sur la bibliothèque suivante après suppression", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, HOBBIT_BD], { libraries: [LIBRARY, BD_LIBRARY] });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    const librariesDialog = await screen.findByRole("dialog", { name: "Bibliothèques" });
    await user.click(
      within(librariesDialog).getByRole("button", { name: "Supprimer Mon carnet" }),
    );
    const confirm = await screen.findByRole("dialog", { name: /Supprimer/ });
    await user.click(within(confirm).getByRole("button", { name: "Supprimer la bibliothèque" }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Bibliothèques" }));
    const remaining = await screen.findByRole("dialog", { name: "Bibliothèques" });
    expect(within(remaining).getByText("BD")).toBeInTheDocument();
    expect(within(remaining).getAllByText("Par défaut")).toHaveLength(1);
    expect(
      within(remaining).queryByRole("button", { name: /Définir par défaut/ }),
    ).not.toBeInTheDocument();
  });
});

describe("App — carnet", () => {
  it("filtre par statut et recherche dans toute la bibliothèque", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(within(statusGroup()).getByRole("radio", { name: /À lire/ }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();

    await user.click(within(statusGroup()).getByRole("radio", { name: /Tous/ }));
    const search = screen.getByRole("searchbox", { name: /Rechercher dans tous les livres/ });
    await user.type(search, "épidémie");
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.getByText(/1 résultat pour/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Effacer la recherche" }));
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();

    const searchAgain = screen.getByRole("searchbox", { name: /Rechercher dans tous les livres/ });
    await user.type(searchAgain, "fantasy");
    expect(await screen.findByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());

    await user.clear(searchAgain);
    await user.type(searchAgain, "introuvable");
    expect(
      await screen.findByRole("heading", { name: "Aucun livre ne correspond à votre recherche." }),
    ).toBeInTheDocument();
  });

  it("affiche l'état vide de la bibliothèque", async () => {
    const fake = createFakeApi([]);
    render(<App api={fake.api} />);
    expect(
      await screen.findByRole("heading", { name: "Commencez votre carnet." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ajouter un premier livre/ })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("affiche une erreur de chargement et permet de réessayer", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], { failFirstBooks: true });
    render(<App api={fake.api} />);
    expect(
      await screen.findByRole("heading", { name: "Impossible de charger les livres." }),
    ).toBeInTheDocument();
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
    expect(
      within(panel).getByText("Sur Arrakis, planète désertique et source de l’Épice."),
    ).toBeInTheDocument();
    expect(within(panel).getByText("science-fiction")).toBeInTheDocument();
    expect(within(panel).getByText("5 sur 5")).toBeInTheDocument();

    await user.click(within(panel).getByRole("radio", { name: "En cours" }));
    await waitFor(() => {
      expect(fake.calls.updates.at(-1)?.payload).toEqual({ status: "reading" });
      expect(fake.calls.updates.at(-1)?.libraryId).toBe("l1");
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
      libraryId: "l1",
      payload: {
        title: "Livre manuel",
        author: "Autrice",
        tags: ["essai", "sf"],
        status: "to-read",
      },
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Ajouter un livre" })).not.toBeInTheDocument(),
    );
  });

  it("restaure le formulaire d'ajout et son brouillon après un rechargement", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([]);
    const first = render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    let dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    await user.type(within(dialog).getByLabelText("Titre"), "Le Hobbit");
    await user.type(within(dialog).getByLabelText("Auteur"), "J. R. R. Tolkien");
    await waitFor(() =>
      expect(document.querySelector("dialog[open]")).toBeInTheDocument(),
    );
    first.unmount();

    const second = render(<App api={fake.api} />);
    dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    expect(within(dialog).getByLabelText("Titre")).toHaveValue("Le Hobbit");
    expect(within(dialog).getByLabelText("Auteur")).toHaveValue("J. R. R. Tolkien");

    await user.click(within(dialog).getByRole("button", { name: "Annuler" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Ajouter un livre" }),
      ).not.toBeInTheDocument(),
    );
    second.unmount();

    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    expect(
      screen.queryByRole("dialog", { name: "Ajouter un livre" }),
    ).not.toBeInTheDocument();
  });

  it("signale un livre déjà présent dans la bibliothèque pendant l'ajout", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "La Peste" });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });

    await user.type(within(dialog).getByLabelText("Titre"), "la peste");
    expect(
      await within(dialog).findByText(
        "Un livre avec le même titre existe déjà dans la bibliothèque.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("même titre")).toBeInTheDocument();
    const notice = within(dialog).getByText("même titre").closest(".duplicate-notice");
    expect(notice).toHaveTextContent("La Peste");

    await user.clear(within(dialog).getByLabelText("Titre"));
    await user.type(within(dialog).getByLabelText("ISBN"), "9782070360420");
    expect(
      await within(dialog).findByText("Ce livre existe déjà dans la bibliothèque."),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("même ISBN")).toBeInTheDocument();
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
    expect(selectedTags(dialog)).toEqual(["science-fiction", "dystopie"]);
    expect(within(dialog).getByLabelText("Description")).toHaveValue(
      "Un monde surveillé par Big Brother.",
    );
    expect(fake.calls.searches).toEqual(["Orwell"]);

    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    expect(await screen.findByRole("heading", { name: "1984" })).toBeInTheDocument();
    expect(fake.calls.creates[0]?.payload).toMatchObject({
      title: "1984",
      author: "George Orwell",
      isbn: "9782070368228",
      tags: ["science-fiction", "dystopie"],
      description: "Un monde surveillé par Big Brother.",
      cover: "/api/covers/isbn/9782070368228",
    });
    expect(fake.calls.coverRetrievals).toEqual(["9782070368228"]);
  });

  it("ajoute un livre directement dans l'emplacement choisi", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([], { locations: { l1: LOCATIONS } });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });

    await user.type(within(dialog).getByLabelText("Titre"), "Livre rangé");
    await user.selectOptions(within(dialog).getByLabelText("Emplacement"), "loc-salon");
    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));

    expect(await screen.findByRole("heading", { name: "Livre rangé" })).toBeInTheDocument();
    expect(fake.calls.creates[0]?.payload).toMatchObject({
      title: "Livre rangé",
      locationId: "loc-salon",
    });
  });

  it("déplace un livre depuis le formulaire de modification", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE_AT_A], { locations: { l1: LOCATIONS } });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const panel = await openPanel(user, "Dune", "Frank Herbert");
    await user.click(within(panel).getByRole("button", { name: "Modifier" }));
    const dialog = await screen.findByRole("dialog", { name: "Modifier le livre" });
    expect(within(dialog).getByLabelText("Emplacement")).toHaveValue("loc-etagere-a");
    await user.selectOptions(within(dialog).getByLabelText("Emplacement"), "loc-bureau-pro");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(fake.calls.updates.at(-1)?.payload).toMatchObject({
        locationId: "loc-bureau-pro",
      }),
    );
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
      expect(fake.calls.updates.at(-1)?.libraryId).toBe("l1");
    });
    await waitFor(() => {
      expect(
        within(panel).getByRole("heading", { name: "La Peste (édition)" }),
      ).toBeInTheDocument();
    });
    expect(within(panel).getByText("Albert Camus", { selector: "p.panel__author" })).toBeInTheDocument();
  });

  it("remplit la description depuis une photo quand la vision est configurée", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([PESTE], {
      descriptionPhotoAvailable: true,
      descriptionText: "La peste racontée par la photo.",
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "La Peste" });
    const panel = await openPanel(user, "La Peste", "Albert Camus");
    await user.click(within(panel).getByRole("button", { name: "Modifier" }));
    const dialog = await screen.findByRole("dialog", { name: "Modifier le livre" });
    const photoInput = await within(dialog).findByLabelText("Photographier la description");
    const photo = new File([new Uint8Array([1, 2, 3])], "description.jpg", {
      type: "image/jpeg",
    });

    await user.upload(photoInput, photo);

    await waitFor(() =>
      expect(within(dialog).getByLabelText("Description")).toHaveValue(
        "La peste racontée par la photo.",
      ),
    );
    expect(fake.calls.descriptionPhotos).toEqual([
      { name: "description.jpg", type: "image/jpeg", size: 3 },
    ]);
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(fake.calls.updates.at(-1)?.payload).toMatchObject({
        description: "La peste racontée par la photo.",
      }),
    );
  });

  it("masque l'action de photo quand la vision n'est pas configurée", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([PESTE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "La Peste" });
    const panel = await openPanel(user, "La Peste", "Albert Camus");
    await user.click(within(panel).getByRole("button", { name: "Modifier" }));
    const dialog = await screen.findByRole("dialog", { name: "Modifier le livre" });
    expect(within(dialog).queryByLabelText("Photographier la description")).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Choisir une photo")).not.toBeInTheDocument();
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
    expect(fake.calls.deletes).toEqual([{ libraryId: "l1", id: "b1" }]);
  });

  it("filtre par statut et Échap ferme la fiche", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const toRead = within(statusGroup()).getByRole("radio", { name: /À lire/ });
    await user.click(toRead);
    expect(toRead).toBeChecked();
    expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }));
    const panel = await screen.findByRole("dialog", { name: "La Peste" });
    fireEvent(panel, new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "La Peste" })).not.toBeInTheDocument());
  });

  it("bascule directement la fiche sur un autre livre puis la ferme au clic extérieur", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await openPanel(user, "Dune", "Frank Herbert");
    await user.click(
      screen.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }),
    );
    const panel = await screen.findByRole("dialog", { name: "La Peste" });
    expect(within(panel).getByText("Albert Camus", { selector: "p.panel__author" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Dune" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("heading", { level: 1, name: "Mon carnet" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "La Peste" })).not.toBeInTheDocument(),
    );
  });

  it("ferme la fiche avec Échap et change le statut depuis une carte sans l’ouvrir", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Statut de Dune" }),
      "reading",
    );
    await waitFor(() =>
      expect(fake.calls.updates).toEqual([
        { libraryId: "l1", id: "b1", payload: { status: "reading" } },
      ]),
    );
    expect(screen.getByRole("combobox", { name: "Statut de Dune" })).toHaveValue("reading");
    expect(screen.getByText("3 livres · 2 en cours · 0 lu")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Dune" })).not.toBeInTheDocument();

    await openPanel(user, "La Peste", "Albert Camus");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "La Peste" })).not.toBeInTheDocument(),
    );
  });

  it("signale l’échec d’un changement de statut depuis la carte et rétablit l’ancien statut", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    fake.api.updateBook = async () => {
      throw new Error("Panne statut.");
    };

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Statut de Dune" }),
      "reading",
    );
    await waitFor(() =>
      expect(document.querySelector(".toast--error")).toHaveTextContent("Panne statut."),
    );
    expect(screen.getByRole("combobox", { name: "Statut de Dune" })).toHaveValue("read");
  });

  it("change le statut depuis la vue liste", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT, PESTE, DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("radio", { name: "Liste" }));
    const list = screen.getByRole("region", { name: "Liste des livres" });
    await user.selectOptions(
      within(list).getByRole("combobox", { name: "Statut de La Peste" }),
      "reading",
    );
    await waitFor(() =>
      expect(fake.calls.updates).toEqual([
        { libraryId: "l1", id: "b2", payload: { status: "reading" } },
      ]),
    );
    expect(
      within(list).getByRole("combobox", { name: "Statut de La Peste" }),
    ).toHaveValue("reading");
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
    await user.click(within(statusGroup()).getByRole("radio", { name: /À lire/ }));
    const search = screen.getByRole("searchbox", { name: /Rechercher dans tous les livres/ });
    await user.type(search, "Arrakis");
    expect(await screen.findByRole("heading", { name: /Aucun résultat dans/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Chercher dans tous les livres" }));
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
  });
});


describe("App — partage de bibliothèque", () => {
  it("gère les membres, les invitations en attente et l’invitation par e-mail", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], {
      members: { l1: [OWNER_MEMBER, CAMILLE_MEMBER] },
      pendingInvitations: { l1: [PENDING_INVITATION] },
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const librariesDialog = await openLibraries(user);
    await user.click(
      within(librariesDialog).getByRole("button", { name: "Partager Mon carnet" }),
    );

    const dialog = await screen.findByRole("dialog", { name: /Partager.*Mon carnet/ });
    expect(await within(dialog).findByText("Camille Claudel")).toBeInTheDocument();
    expect(within(dialog).getByText(/Vous · Propriétaire/)).toBeInTheDocument();
    expect(within(dialog).getByText("paul@exemple.fr")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Quitter la bibliothèque" })).not.toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Retirer Camille Claudel de la bibliothèque" }),
    );
    expect(within(dialog).getByText(/Retirer Camille Claudel ?/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Retirer" }));
    await waitFor(() => expect(within(dialog).queryByText("Camille Claudel")).not.toBeInTheDocument());
    expect(fake.calls.memberRemovals).toEqual([{ libraryId: "l1", userId: "u2" }]);

    await user.click(
      within(dialog).getByRole("button", { name: "Annuler l’invitation de paul@exemple.fr" }),
    );
    await waitFor(() => expect(within(dialog).queryByText("paul@exemple.fr")).not.toBeInTheDocument());
    expect(fake.calls.invitationCancels).toEqual([{ libraryId: "l1", invitationId: "inv-1" }]);

    await user.click(within(dialog).getByRole("button", { name: "Inviter" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Indiquez une adresse e-mail.");
    const inviteInput = within(dialog).getByLabelText("Adresse e-mail");
    await user.type(inviteInput, "  PAUL@EXEMPLE.FR ");
    await user.click(within(dialog).getByRole("button", { name: "Inviter" }));
    expect(await within(dialog).findByText("Invitation envoyée à paul@exemple.fr.")).toBeInTheDocument();
    expect(within(dialog).getByText("paul@exemple.fr")).toBeInTheDocument();
    expect(inviteInput).toHaveValue("");
    expect(fake.calls.memberInvites).toEqual([{ libraryId: "l1", email: "paul@exemple.fr" }]);
  });

  it("affiche l’erreur d’invitation et permet de réessayer le chargement des membres", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], {
      members: { l1: [OWNER_MEMBER] },
      pendingInvitations: { l1: [PENDING_INVITATION] },
    });
    const listMembers = fake.api.listLibraryMembers;
    let attempts = 0;
    fake.api.listLibraryMembers = async (libraryId) => {
      attempts += 1;
      if (attempts === 1) throw new Error("Serveur indisponible.");
      return listMembers(libraryId);
    };
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const librariesDialog = await openLibraries(user);
    await user.click(
      within(librariesDialog).getByRole("button", { name: "Partager Mon carnet" }),
    );
    const dialog = await screen.findByRole("dialog", { name: /Partager.*Mon carnet/ });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Serveur indisponible.");
    await user.click(within(dialog).getByRole("button", { name: "Réessayer" }));
    expect(await within(dialog).findByText("Vous · Propriétaire")).toBeInTheDocument();

    fake.api.inviteMember = async () => {
      throw new Error("Aucun compte n’utilise cette adresse e-mail.");
    };
    await user.type(within(dialog).getByLabelText("Adresse e-mail"), "inconnu@exemple.fr");
    await user.click(within(dialog).getByRole("button", { name: "Inviter" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Aucun compte n’utilise cette adresse e-mail.",
    );
    expect(within(dialog).getByLabelText("Adresse e-mail")).toHaveAttribute("aria-invalid", "true");
  });

  it("permet à un membre de consulter les membres puis de quitter la bibliothèque", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], { libraries: [LIBRARY, SHARED_LIBRARY] });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const librariesDialog = await openLibraries(user);
    expect(await within(librariesDialog).findByText("Partagée par Camille Claudel")).toBeInTheDocument();
    await user.click(
      within(librariesDialog).getByRole("button", { name: "Membres de Romans de Camille (Camille Claudel)" }),
    );
    const dialog = await screen.findByRole("dialog", { name: /Membres de.*Romans de Camille/ });
    expect(await within(dialog).findByText(/Vous · Membre/)).toBeInTheDocument();
    expect(within(dialog).getByText("Camille Claudel")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Adresse e-mail")).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Quitter la bibliothèque" }));
    expect(within(dialog).getByText(/Quitter « Romans de Camille » ?/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Quitter" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Membres de/ })).not.toBeInTheDocument());
    expect(await screen.findByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    expect(fake.calls.leaves).toEqual(["l3"]);
    const remainingLibraries = await openLibraries(user);
    expect(within(remainingLibraries).queryByText("Romans de Camille")).not.toBeInTheDocument();
  });

  it("accepte une invitation reçue, refuse l’autre et ajoute la bibliothèque partagée", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE], {
      invitations: [INCOMING_INVITATION, INCOMING_POETRY_INVITATION],
    });
    render(<App api={fake.api} />);
    expect(await screen.findByRole("heading", { name: "Invitations en attente" })).toBeInTheDocument();
    expect(screen.getAllByText(/vous invite à rejoindre la bibliothèque/)).toHaveLength(2);
    expect(screen.getByText("Camille Claudel")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /Accepter l’invitation à la bibliothèque.*Les classiques/ }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", {
          name: /Accepter l’invitation à la bibliothèque.*Les classiques/,
        }),
      ).not.toBeInTheDocument(),
    );
    expect(fake.calls.invitationAccepts).toEqual(["inv-a"]);
    let librariesDialog = await openLibraries(user);
    expect(
      await within(librariesDialog).findByText("Les classiques de Camille"),
    ).toBeInTheDocument();
    await user.click(within(librariesDialog).getByRole("button", { name: "Fermer" }));

    await user.click(
      screen.getByRole("button", { name: /Refuser l’invitation à la bibliothèque.*Poésie/ }),
    );
    await waitFor(() => expect(screen.queryByText("Invitations en attente")).not.toBeInTheDocument());
    expect(fake.calls.invitationDeclines).toEqual(["inv-b"]);
    librariesDialog = await openLibraries(user);
    expect(within(librariesDialog).queryByText("Poésie")).not.toBeInTheDocument();
  });
});

const UNLOCATED_1984: Book = {
  ...HOBBIT,
  id: "b5",
  title: "1984",
  author: "George Orwell",
  locationId: null,
};

function bookCard(title: string): HTMLElement {
  const card = screen.getByRole("heading", { name: title }).closest(".book-item");
  if (!(card instanceof HTMLElement)) throw new Error("Carte introuvable.");
  return card;
}

describe("App — emplacements physiques", () => {
  it("affiche, filtre, recherche et trie par emplacement", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE_AT_A, PESTE_AT_SALON, HOBBIT_AT_BUREAU, UNLOCATED_1984], {
      locations: { l1: LOCATIONS },
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    expect(within(bookCard("Dune")).getByText("Mon carnet › Maison › Salon › Étagère A")).toBeInTheDocument();
    expect(within(bookCard("La Peste")).getByText("Mon carnet › Maison › Salon")).toBeInTheDocument();
    expect(within(bookCard("Le Hobbit")).getByText("Mon carnet › Bureau pro")).toBeInTheDocument();
    expect(within(bookCard("1984")).getByText("Mon carnet › Non rangé")).toBeInTheDocument();
    const rail = screen.getByRole("complementary", { name: "Filtres" });
    expect(within(rail).getByRole("radio", { name: /Non rangés/ })).toBeInTheDocument();
    expect(within(rail).getByRole("radio", { name: "Mon carnet › Maison, 2 livres" })).toBeInTheDocument();
    expect(within(rail).getByRole("radio", { name: "Mon carnet › Maison › Salon, 2 livres" })).toBeInTheDocument();
    expect(
      within(rail).getByRole("radio", { name: "Mon carnet › Maison › Salon › Étagère A, 1 livre" }),
    ).toBeInTheDocument();
    await user.click(within(rail).getByRole("radio", { name: "Mon carnet › Maison, 2 livres" }));
    expect(screen.getByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Le Hobbit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "1984" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retirer le filtre d’emplacement" }));
    expect(await screen.findByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    await user.click(within(rail).getByRole("radio", { name: /Non rangés/ }));
    expect(await screen.findByRole("heading", { name: "1984" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retirer le filtre d’emplacement" }));

    const search = screen.getByRole("searchbox", { name: /Rechercher dans tous les livres/ });
    await user.type(search, "salon");
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Le Hobbit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "1984" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Effacer la recherche" }));

    await user.selectOptions(screen.getByLabelText("Trier les livres"), "location");
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
      "Filtres",
      "Le Hobbit",
      "La Peste",
      "Dune",
      "1984",
    ]);
  });

  it("gère l’arborescence : création, renommage, suppression et accès depuis le filtre", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([UNLOCATED_1984], { locations: { l1: [] } });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "1984" });

    await user.click(screen.getByRole("button", { name: "Gérer les emplacements" }));
    const manager = await screen.findByRole("dialog", { name: "Gérer les emplacements" });

    await user.click(within(manager).getByRole("button", { name: "Ajouter un bâtiment dans Mon carnet" }));
    let form = await screen.findByRole("dialog", { name: /Nouveau bâtiment dans/ });
    await user.click(within(form).getByRole("button", { name: "Créer" }));
    expect(within(form).getByRole("alert")).toHaveTextContent("Donnez un nom à cet emplacement.");
    await user.type(within(form).getByLabelText("Nom"), "Grenier");
    await user.click(within(form).getByRole("button", { name: "Créer" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Nouveau bâtiment dans/ })).not.toBeInTheDocument());
    expect(within(manager).getByText("Grenier")).toBeInTheDocument();

    await user.click(within(manager).getByRole("button", { name: "Ajouter une salle dans Mon carnet › Grenier" }));
    form = await screen.findByRole("dialog", { name: /Nouvelle salle dans/ });
    await user.type(within(form).getByLabelText("Nom"), "Étage");
    await user.click(within(form).getByRole("button", { name: "Créer" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /Nouvelle salle dans/ })).not.toBeInTheDocument(),
    );
    expect(within(manager).getByRole("button", { name: "Ajouter une étagère dans Mon carnet › Grenier › Étage" })).toBeInTheDocument();

    await user.click(
      within(manager).getByRole("button", { name: "Ajouter une étagère dans Mon carnet › Grenier › Étage" }),
    );
    form = await screen.findByRole("dialog", { name: /Nouvelle étagère dans/ });
    await user.type(within(form).getByLabelText("Nom"), "Étagère haute");
    await user.click(within(form).getByRole("button", { name: "Créer" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /Nouvelle étagère dans/ })).not.toBeInTheDocument(),
    );

    await user.click(within(manager).getByRole("button", { name: "Renommer Mon carnet › Grenier › Étage" }));
    form = await screen.findByRole("dialog", { name: /Renommer/ });
    const nameInput = within(form).getByLabelText("Nom");
    expect(nameInput).toHaveValue("Étage");
    await user.clear(nameInput);
    await user.type(nameInput, "Combles");
    await user.click(within(form).getByRole("button", { name: "Renommer" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Renommer/ })).not.toBeInTheDocument());
    expect(
      within(manager).getByRole("button", { name: "Supprimer Mon carnet › Grenier › Combles › Étagère haute" }),
    ).toBeInTheDocument();

    await user.click(within(manager).getByRole("button", { name: "Supprimer Mon carnet › Grenier" }));
    const confirm = await screen.findByRole("dialog", { name: /Supprimer.*Grenier/ });
    expect(confirm).toHaveTextContent("Aucun livre n’est rangé ici.");
    await user.click(within(confirm).getByRole("button", { name: "Supprimer" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Supprimer.*Grenier/ })).not.toBeInTheDocument());
    expect(within(manager).queryByText("Grenier")).not.toBeInTheDocument();
    expect(fake.calls.locationCreates).toHaveLength(3);
    expect(fake.calls.locationUpdates).toHaveLength(1);
    expect(fake.calls.locationDeletes).toEqual([{ libraryId: "l1", id: "loc-1" }]);
  });

  it("supprime un emplacement habité et laisse les livres non rangés", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE_AT_A, PESTE_AT_SALON, HOBBIT_AT_BUREAU, UNLOCATED_1984], {
      locations: { l1: LOCATIONS },
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("button", { name: "Gérer les emplacements" }));
    const manager = await screen.findByRole("dialog", { name: "Gérer les emplacements" });
    await user.click(within(manager).getByRole("button", { name: "Supprimer Mon carnet › Maison" }));
    const confirm = await screen.findByRole("dialog", { name: /Supprimer.*Maison/ });
    expect(confirm).toHaveTextContent("2 livres seront marqués « Non rangés ».");
    await user.click(within(confirm).getByRole("button", { name: "Supprimer" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Supprimer.*Maison/ })).not.toBeInTheDocument());
    await user.click(within(manager).getAllByRole("button", { name: "Fermer" })[0]!);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Gérer les emplacements" })).not.toBeInTheDocument());

    expect(within(bookCard("Dune")).getByText("Mon carnet › Non rangé")).toBeInTheDocument();
    expect(within(bookCard("La Peste")).getByText("Mon carnet › Non rangé")).toBeInTheDocument();
    const rail = screen.getByRole("complementary", { name: "Filtres" });
    expect(
      within(rail).getByRole("radio", { name: /Non rangés, 3 livres/ }),
    ).toBeInTheDocument();
  });

  it("affiche les livres non rangés depuis la gestion des emplacements", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE_AT_A, UNLOCATED_1984], {
      locations: { l1: LOCATIONS },
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Gérer les emplacements" }));
    const manager = await screen.findByRole("dialog", { name: "Gérer les emplacements" });
    await user.click(within(manager).getByRole("button", { name: "Voir les livres" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Gérer les emplacements" })).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole("heading", { name: "1984" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Filtres actifs" })).getByText("Non rangés"),
    ).toBeInTheDocument();
  });

  it("déplace un livre depuis sa fiche, puis le range dans un emplacement", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE_AT_A], { locations: { l1: LOCATIONS } });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }));
    const panel = await screen.findByRole("dialog", { name: "Dune" });
    expect(within(panel).getByText("Mon carnet › Maison › Salon › Étagère A")).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Déplacer" }));
    let moveDialog = await screen.findByRole("dialog", { name: /Déplacer.*Dune/ });
    await user.click(within(moveDialog).getByRole("radio", { name: /^Bureau pro,/ }));
    await user.click(within(moveDialog).getByRole("button", { name: "Déplacer" }));
    await waitFor(() => expect(moveDialog).not.toBeInTheDocument());
    expect(within(panel).getByText("Mon carnet › Bureau pro")).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Déplacer" }));
    moveDialog = await screen.findByRole("dialog", { name: /Déplacer.*Dune/ });
    await user.click(within(moveDialog).getByRole("radio", { name: /^Non rangé,/ }));
    await user.click(within(moveDialog).getByRole("button", { name: "Déplacer" }));
    await waitFor(() => expect(moveDialog).not.toBeInTheDocument());
    expect(within(panel).getByText("Mon carnet › Non rangé")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Ranger le livre" })).toBeInTheDocument();
    expect(fake.calls.updates).toEqual([
      { libraryId: "l1", id: "b1", payload: { locationId: "loc-bureau-pro" } },
      { libraryId: "l1", id: "b1", payload: { locationId: null } },
    ]);
  });
});

describe("App — couvertures", () => {
  it("récupère automatiquement, retire puis enregistre une couverture par ISBN", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    expect(
      within(dialog).getByRole("button", { name: "Rechercher les informations manquantes" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Récupérer la couverture" }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Récupérer le résumé" }),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByText("Couverture manquante")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Titre"), "L’Étranger");
    await user.type(within(dialog).getByLabelText("ISBN"), "9782070360024");
    expect(await within(dialog).findByText("Couverture récupérée et mise en cache.")).toBeInTheDocument();
    expect(dialog.querySelector("img.cover__img")).toHaveAttribute(
      "src",
      "/api/covers/isbn/9782070360024",
    );
    expect(fake.calls.coverRetrievals).toEqual(["9782070360024"]);

    await user.click(within(dialog).getByRole("button", { name: "Retirer la couverture" }));
    expect(within(dialog).getByText("Couverture manquante")).toBeInTheDocument();
    expect(within(dialog).getByText("Couverture retirée.")).toBeInTheDocument();
    expect(dialog.querySelector("img.cover__img")).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    expect(fake.calls.creates[0]?.payload).toMatchObject({
      title: "L’Étranger",
      isbn: "9782070360024",
      cover: null,
    });
  });

  it("signale une couverture introuvable et prépare un résultat de métadonnées avec une couverture locale", async () => {
    const user = userEvent.setup();
    const metadata: BookMetadata = {
      title: "Les Misérables",
      author: "Victor Hugo",
      isbn: "9782070409228",
      description: "Un classique.",
      tags: ["classique"],
      cover: "https://covers.openlibrary.org/b/id/42-L.jpg",
    };
    const fake = createFakeApi([], { searchResults: [metadata] });
    fake.api.retrieveCover = async () => {
      throw new Error("Aucune couverture trouvée pour cet ISBN.");
    };
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    await user.type(within(dialog).getByLabelText("ISBN"), "9782070409228");
    expect(
      await within(dialog).findByText(
        "Aucune couverture trouvée pour cet ISBN. Vous pouvez téléverser une image.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Téléverser une couverture")).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("button", { name: "Rechercher les informations manquantes" }),
    );
    await waitFor(() =>
      expect(within(dialog).getByLabelText("Description")).toHaveValue("Un classique."),
    );
    expect(within(dialog).getByLabelText("Auteur")).toHaveValue("Victor Hugo");
    expect(selectedTags(dialog)).toEqual(["classique"]);
    expect(
      within(dialog).getByText(
        "Aucune couverture trouvée pour cet ISBN. Vous pouvez téléverser une image.",
      ),
    ).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Titre, auteur ou ISBN"), "Hugo");
    await user.click(within(dialog).getByRole("button", { name: "Rechercher" }));
    const result = await within(dialog).findByRole("button", { name: /Préremplir le formulaire avec Les Misérables/ });
    await user.click(result);
    expect(dialog.querySelector("img.cover__img")).toHaveAttribute(
      "src",
      "/api/covers/isbn/9782070409228",
    );
  });

  it("récupère la couverture manquante depuis la fiche d’un livre existant", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([PESTE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "La Peste" });
    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }));
    const panel = await screen.findByRole("dialog", { name: "La Peste" });
    expect(within(panel).getByText("Couverture manquante")).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Récupérer la couverture" }));
    await waitFor(() =>
      expect(within(panel).queryByText("Couverture manquante")).not.toBeInTheDocument(),
    );
    expect(fake.calls.coverRetrievals).toEqual(["9782070360420"]);
    expect(fake.calls.updates).toEqual([
      {
        libraryId: "l1",
        id: "b2",
        payload: { cover: "/api/covers/isbn/9782070360420" },
      },
    ]);
  });

  it("téléverse une couverture dans le formulaire et l’enregistre avec le livre", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    const image = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])],
      "couverture.png",
      { type: "image/png" },
    );
    await user.upload(within(dialog).getByLabelText("Téléverser une couverture"), image);
    expect(await within(dialog).findByText("Couverture téléversée.")).toBeInTheDocument();
    expect(dialog.querySelector("img.cover__img")).toHaveAttribute(
      "src",
      "/api/covers/uploads/upload-1",
    );
    expect(fake.calls.coverUploads).toEqual([
      { libraryId: "l1", name: "couverture.png", type: "image/png", size: 11 },
    ]);

    await user.type(within(dialog).getByLabelText("Titre"), "L’Étranger");
    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    expect(fake.calls.creates[0]?.payload).toMatchObject({
      title: "L’Étranger",
      cover: "/api/covers/uploads/upload-1",
    });
  });

  it("refuse un format non pris en charge et signale un échec de téléversement", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const fake = createFakeApi([]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Commencez votre carnet." });
    await user.click(screen.getByRole("button", { name: "Ajouter un livre" }));
    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    const input = within(dialog).getByLabelText("Téléverser une couverture");

    await user.upload(input, new File(["<svg/>"], "couverture.svg", { type: "image/svg+xml" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Format d'image non pris en charge. Utilisez JPEG, PNG, WebP ou GIF.",
    );

    fake.api.uploadCover = async () => {
      throw new Error("Stockage indisponible.");
    };
    await user.upload(
      input,
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "ok.png", {
        type: "image/png",
      }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Stockage indisponible.");
    expect(dialog.querySelector("img.cover__img")).not.toBeInTheDocument();
  });

  it("téléverse une couverture manquante depuis la fiche, même sans ISBN", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([HOBBIT]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Le Hobbit" });
    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de Le Hobbit, de J.R.R. Tolkien" }));
    const panel = await screen.findByRole("dialog", { name: "Le Hobbit" });
    expect(within(panel).getByText("Couverture manquante")).toBeInTheDocument();
    expect(within(panel).getByText("Ajoutez un ISBN pour la récupérer automatiquement.")).toBeInTheDocument();
    expect(within(panel).getByLabelText("Prendre une photo")).toHaveAttribute(
      "capture",
      "environment",
    );
    const image = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "hobbit.png",
      { type: "image/png" },
    );
    await user.upload(within(panel).getByLabelText("Téléverser une couverture"), image);
    await waitFor(() =>
      expect(within(panel).queryByText("Couverture manquante")).not.toBeInTheDocument(),
    );
    expect(panel.querySelector("img.cover__img")).toHaveAttribute(
      "src",
      "/api/covers/uploads/upload-1",
    );
    expect(fake.calls.coverUploads).toEqual([
      { libraryId: "l1", name: "hobbit.png", type: "image/png", size: 8 },
    ]);
    expect(fake.calls.updates).toEqual([
      {
        libraryId: "l1",
        id: "b3",
        payload: { cover: "/api/covers/uploads/upload-1" },
      },
    ]);
  });

  it("affiche la provenance et la date d’une couverture BnF dans la fiche", async () => {
    const user = userEvent.setup();
    const boruto = createDomainBook(
      {
        id: "b6",
        libraryId: "l1",
        title: "Boruto",
        author: "Mikio Ikemoto",
        tags: ["manga"],
        isbn: "9782505123347",
        cover: "https://exemple.test/boruto.jpg",
      },
      "2025-01-10",
    );
    const withLocalCover: Book = {
      ...boruto,
      cover: "/api/covers/isbn/9782505123347",
    };
    const fake = createFakeApi([withLocalCover]);
    fake.api.getCoverMetadata = async (isbn) => {
      fake.calls.coverMetadataRequests.push(isbn);
      return { source: "bnf", fetchedAt: "2026-12-26T10:00:00.000Z" };
    };
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Boruto" });
    await user.click(
      screen.getByRole("button", { name: "Ouvrir la fiche de Boruto, de Mikio Ikemoto" }),
    );
    const panel = await screen.findByRole("dialog", { name: "Boruto" });
    expect(await within(panel).findByText(/Bibliothèque nationale de France/)).toBeInTheDocument();
    expect(within(panel).getByText("26 décembre 2026")).toBeInTheDocument();
    expect(fake.calls.coverMetadataRequests).toEqual(["9782505123347"]);
  });

  it("change la couverture d’un livre depuis sa fiche et refuse un fichier invalide", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }));
    const panel = await screen.findByRole("dialog", { name: "Dune" });
    const input = within(panel).getByLabelText("Changer la couverture");

    await user.upload(input, new File(["pas une image"], "dune.txt", { type: "text/plain" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent(
      "Format d'image non pris en charge. Utilisez JPEG, PNG, WebP ou GIF.",
    );

    fake.api.uploadCover = async () => {
      throw new Error("Stockage indisponible.");
    };
    await user.upload(
      input,
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "dune.jpg", { type: "image/jpeg" }),
    );
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Stockage indisponible.");
    expect(fake.calls.updates).toEqual([]);
  });

  it("récupère les informations manquantes depuis la fiche sans ouvrir le formulaire", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([ASTERIX], {
      searchResults: [
        {
          title: "Astérix",
          author: "René Goscinny",
          isbn: null,
          description: "Un village gaulois résiste.",
          tags: ["bd"],
          cover: null,
        },
      ],
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Astérix" });
    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de Astérix, de René Goscinny" }));
    const panel = await screen.findByRole("dialog", { name: "Astérix" });

    await user.click(
      within(panel).getByRole("button", { name: "Rechercher les informations manquantes" }),
    );

    expect(await within(panel).findByText("Un village gaulois résiste.")).toBeInTheDocument();
    expect(within(panel).getByText("Information manquante récupérée : description.")).toBeInTheDocument();
    expect(
      within(panel).queryByRole("button", { name: "Rechercher les informations manquantes" }),
    ).not.toBeInTheDocument();
    expect(fake.calls.searches).toEqual(["Astérix René Goscinny"]);
    expect(fake.calls.coverRetrievals).toEqual([]);
    expect(fake.calls.updates).toEqual([
      {
        libraryId: "l1",
        id: "b5",
        payload: { description: "Un village gaulois résiste." },
      },
    ]);
  });

  it("masque la recherche des informations manquantes quand tout est renseigné", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }));
    const panel = await screen.findByRole("dialog", { name: "Dune" });
    expect(
      within(panel).queryByRole("button", { name: "Rechercher les informations manquantes" }),
    ).not.toBeInTheDocument();
  });

  it("complète aussi la couverture depuis la fiche quand un ISBN est présent", async () => {
    const user = userEvent.setup();
    const missing = createDomainBook(
      {
        id: "b9",
        libraryId: "l1",
        title: "Les Misérables",
        isbn: "9782070409228",
        tags: [],
        description: null,
        cover: null,
      },
      "2025-01-10",
    );
    const fake = createFakeApi([missing], {
      searchResults: [
        {
          title: "Les Misérables",
          author: "Victor Hugo",
          isbn: "9782070409228",
          description: "L’histoire de Jean Valjean.",
          tags: ["roman", "classique"],
          cover: null,
        },
      ],
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Les Misérables" });
    await user.click(screen.getByRole("button", { name: "Ouvrir la fiche de Les Misérables" }));
    const panel = await screen.findByRole("dialog", { name: "Les Misérables" });

    await user.click(
      within(panel).getByRole("button", { name: "Rechercher les informations manquantes" }),
    );

    expect(await within(panel).findByText("L’histoire de Jean Valjean.")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(panel).queryByRole("button", { name: "Rechercher les informations manquantes" }),
      ).not.toBeInTheDocument(),
    );
    expect(fake.calls.searches).toEqual(["9782070409228"]);
    expect(fake.calls.coverRetrievals).toEqual(["9782070409228"]);
    expect(fake.calls.updates).toEqual([
      {
        libraryId: "l1",
        id: "b9",
        payload: {
          author: "Victor Hugo",
          description: "L’histoire de Jean Valjean.",
          tags: ["roman", "classique"],
          cover: "/api/covers/isbn/9782070409228",
        },
      },
    ]);
  });
});


describe("App — liste Rayonnage", () => {
  it("filtre par tag et note, affiche les puces et efface les filtres", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, PESTE, HOBBIT, ASTERIX]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const rail = screen.getByRole("complementary", { name: "Filtres" });

    await user.click(within(rail).getByRole("checkbox", { name: /#bd/ }));
    expect(screen.getByRole("heading", { name: "Astérix" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument();

    await user.click(within(rail).getByRole("checkbox", { name: /#humour/ }));
    await user.click(within(rail).getByRole("radio", { name: /4 étoiles et plus/ }));
    expect(screen.getByRole("heading", { name: "Astérix" })).toBeInTheDocument();
    const chips = screen.getByRole("group", { name: "Filtres actifs" });
    expect(within(chips).getByText("#bd")).toBeInTheDocument();
    expect(within(chips).getByText("#humour")).toBeInTheDocument();
    expect(within(chips).getByText("4 étoiles et plus")).toBeInTheDocument();
    expect(screen.getByText("1 résultat sur 4 livres")).toBeInTheDocument();
    expect(
      within(statusGroup()).getByRole("radio", { name: /Tous/ }).closest("label"),
    ).toHaveTextContent("1");

    await user.click(within(rail).getByRole("checkbox", { name: /#roman/ }));
    expect(screen.getByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByText("2 résultats sur 4 livres")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retirer le filtre bd" }));
    expect(screen.getByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Astérix" })).toBeInTheDocument();
    expect(screen.getByText("2 résultats sur 4 livres")).toBeInTheDocument();

    await user.click(within(rail).getByRole("button", { name: "Réinitialiser" }));
    expect(screen.queryByRole("group", { name: "Filtres actifs" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();

    await user.click(within(rail).getByRole("checkbox", { name: /#bd/ }));
    await user.click(within(rail).getByRole("radio", { name: /Non notés/ }));
    expect(
      await screen.findByRole("heading", { name: "Aucun livre ne correspond à ces filtres." }),
    ).toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "Livres filtrés" });
    await user.click(within(panel).getByRole("button", { name: "Effacer les filtres" }));
    expect(screen.getByRole("heading", { name: "Dune" })).toBeInTheDocument();
  });

  it("applique les facettes depuis le dialogue de filtres", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, PESTE, HOBBIT, ASTERIX]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("button", { name: "Filtres" }));
    const dialog = await screen.findByRole("dialog", { name: "Filtres" });
    await user.click(within(dialog).getByRole("checkbox", { name: /#bd/ }));
    await user.click(within(dialog).getByRole("radio", { name: /Informations manquantes/ }));
    await user.click(within(dialog).getByRole("button", { name: /Voir/ }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Filtres" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: "Astérix" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument();
  });

  it("filtre les livres aux informations manquantes", async () => {
    const user = userEvent.setup();
    const complete = createDomainBook(
      {
        id: "complet",
        libraryId: "l1",
        title: "Livre complet",
        author: "Autrice",
        isbn: "9782070368228",
        description: "Un résumé.",
        tags: ["roman"],
        cover: "https://exemple.test/complet.jpg",
        locationId: "loc-etagere-a",
      },
      "2025-01-01",
    );
    const incomplete = createDomainBook(
      {
        id: "incomplet",
        libraryId: "l1",
        title: "Livre incomplet",
        author: "Auteur",
        isbn: "9782070360420",
        description: "Un résumé.",
        tags: ["roman"],
        locationId: "loc-etagere-a",
      },
      "2025-01-02",
    );
    const fake = createFakeApi([complete, incomplete], { locations: { l1: LOCATIONS } });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Livre complet" });

    const rail = screen.getByRole("complementary", { name: "Filtres" });
    await user.click(within(rail).getByRole("radio", { name: /Informations manquantes/ }));
    expect(screen.getByRole("heading", { name: "Livre incomplet" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Livre complet" })).not.toBeInTheDocument();
    const chips = screen.getByRole("group", { name: "Filtres actifs" });
    expect(within(chips).getByText("Informations manquantes")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Retirer le filtre Informations manquantes" }),
    );
    expect(screen.getByRole("heading", { name: "Livre complet" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Filtres actifs" })).not.toBeInTheDocument();
  });

  it("passe en vue liste, trie par en-tête et mémorise tri et vue", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, PESTE, HOBBIT, ASTERIX]);
    const first = render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("radio", { name: "Liste" }));
    const list = screen.getByRole("region", { name: "Liste des livres" });
    await user.selectOptions(screen.getByLabelText("Trier les livres"), "title-asc");
    expect(
      within(list)
        .getAllByRole("button", { name: /Ouvrir la fiche de/ })
        .map((button) => button.querySelector(".table-book__title")?.textContent),
    ).toEqual(["Astérix", "Dune", "La Peste", "Le Hobbit"]);
    expect(within(list).getByRole("columnheader", { name: /Livre/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await user.click(within(list).getByRole("button", { name: /Livre — Trier par titre/ }));
    expect(within(list).getByRole("columnheader", { name: /Livre/ })).toHaveAttribute(
      "aria-sort",
      "descending",
    );
    expect(
      within(list)
        .getAllByRole("button", { name: /Ouvrir la fiche de/ })
        .map((button) => button.querySelector(".table-book__title")?.textContent),
    ).toEqual(["Le Hobbit", "La Peste", "Dune", "Astérix"]);
    await waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(LIST_PREFERENCES_KEY) ?? "{}")).toMatchObject({
        sort: "title-desc",
        view: "list",
      }),
    );
    first.unmount();

    const second = createFakeApi([DUNE, PESTE, HOBBIT, ASTERIX]);
    render(<App api={second.api} />);
    await screen.findByRole("region", { name: "Liste des livres" });
    expect(screen.getByRole("radio", { name: "Liste" })).toBeChecked();
    expect(screen.getByLabelText("Trier les livres")).toHaveValue("title-desc");
    expect(
      within(screen.getByRole("region", { name: "Liste des livres" }))
        .getAllByRole("button", { name: /Ouvrir la fiche de/ })
        .map((button) => button.querySelector(".table-book__title")?.textContent),
    ).toEqual(["Le Hobbit", "La Peste", "Dune", "Astérix"]);
  });
});

describe("App — installer l'application", () => {
  function beforeInstallPrompt(prompt: ReturnType<typeof vi.fn>): Event {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.defineProperty(event, "prompt", { value: prompt });
    Object.defineProperty(event, "userChoice", {
      value: Promise.resolve({ outcome: "accepted", platform: "web" }),
    });
    return event;
  }

  it("capture l'invite native, l'utilise et masque l'action après installation", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    const prompt = vi.fn(async () => undefined);
    const event = beforeInstallPrompt(prompt);
    window.dispatchEvent(event);
    const install = await screen.findByRole("button", {
      name: "Installer l’application",
    });
    expect(event.defaultPrevented).toBe(true);

    await user.click(install);
    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
    window.dispatchEvent(new Event("appinstalled"));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Installer l’application" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("montre les consignes d'installation sans invite native", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("button", { name: "Installer l’application" }));

    const dialog = await screen.findByRole("dialog", { name: "Installer Mediatech" });
    expect(within(dialog).getByText("iPhone et iPad")).toBeInTheDocument();
    expect(within(dialog).getByText("Android")).toBeInTheDocument();
  });
});

describe("App — prêts et emprunts", () => {
  it("enregistre, modifie, clôt puis supprime un prêt depuis la fiche", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, PESTE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    const panel = await openPanel(user, "Dune", "Frank Herbert");
    expect(within(panel).getByText("Aucun prêt en cours.")).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Nouveau prêt" }));
    const createDialog = await screen.findByRole("dialog", { name: "Enregistrer un prêt" });
    await user.type(within(createDialog).getByLabelText("Prêté à"), "Marie");
    await user.click(within(createDialog).getByRole("button", { name: "Enregistrer le prêt" }));

    await waitFor(() => expect(fake.calls.loanCreates).toHaveLength(1));
    expect(fake.calls.loanCreates[0]).toMatchObject({
      libraryId: "l1",
      bookId: "b1",
      payload: { direction: "lent", counterparty: "Marie", loanedOn: "2026-12-25" },
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Enregistrer un prêt" })).not.toBeInTheDocument(),
    );
    expect(within(panel).getByText(/Prêté à Marie/)).toBeInTheDocument();
    expect(screen.getByText(/1 prêté/)).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Modifier le prêt" }));
    const editDialog = await screen.findByRole("dialog", { name: "Modifier le prêt" });
    expect(within(editDialog).getByLabelText("Prêté à")).toHaveValue("Marie");
    await user.clear(within(editDialog).getByLabelText("Prêté à"));
    await user.type(within(editDialog).getByLabelText("Prêté à"), "Paul");
    await user.click(within(editDialog).getByRole("button", { name: "Enregistrer les modifications" }));

    await waitFor(() => expect(fake.calls.loanUpdates).toHaveLength(1));
    expect(fake.calls.loanUpdates[0]?.payload).toMatchObject({ counterparty: "Paul" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Modifier le prêt" })).not.toBeInTheDocument(),
    );
    expect(within(panel).getByText(/Prêté à Paul/)).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Marquer comme rendu" }));
    await waitFor(() => expect(fake.calls.loanReturns).toHaveLength(1));
    await waitFor(() =>
      expect(within(panel).getByText("Aucun prêt en cours.")).toBeInTheDocument(),
    );
    expect(within(panel).getByText(/Prêté à Paul · rendu le/)).toBeInTheDocument();
    expect(screen.queryByText(/1 prêté/)).not.toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Supprimer le prêt de Paul" }));
    const confirm = await screen.findByRole("dialog", { name: "Supprimer ce prêt ?" });
    await user.click(within(confirm).getByRole("button", { name: "Supprimer le prêt" }));
    await waitFor(() => expect(fake.calls.loanDeletes).toHaveLength(1));
    await waitFor(() =>
      expect(within(panel).queryByText(/Prêté à Paul · rendu le/)).not.toBeInTheDocument(),
    );
  });

  it("filtre les livres par prêt et cherche par personne", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, PESTE, HOBBIT], {
      loans: [LOAN_DUNE, LOAN_PESTE],
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    expect(screen.getByText(/1 prêté/)).toBeInTheDocument();
    expect(screen.getByText(/1 emprunté/)).toBeInTheDocument();
    const rail = screen.getByRole("complementary", { name: "Filtres" });

    await user.click(within(rail).getByRole("radio", { name: /Prêtés/ }));
    expect(screen.getByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "La Peste" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Le Hobbit" })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Filtres actifs" })).getByText("Prêtés"),
    ).toBeInTheDocument();

    await user.click(within(rail).getByRole("radio", { name: /Empruntés/ }));
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument();

    await user.click(within(rail).getByRole("radio", { name: /En retard/ }));
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Le Hobbit" })).not.toBeInTheDocument();

    await user.click(within(rail).getByRole("radio", { name: /Sans prêt/ }));
    expect(screen.getByRole("heading", { name: "Le Hobbit" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "La Peste" })).not.toBeInTheDocument();

    await user.click(within(rail).getByRole("button", { name: "Réinitialiser" }));
    expect(screen.getByRole("heading", { name: "Dune" })).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox"), "paul");
    expect(screen.getByRole("heading", { name: "La Peste" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument();
  });
});

describe("App — bibliothécaire", () => {
  it("ouvre un livre trouvé dans une autre bibliothèque sans changer la liste", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, HOBBIT_BD], {
      libraries: [LIBRARY, BD_LIBRARY],
    });
    fake.api.askAssistant = async (question) => ({
      answer: `Le Hobbit correspond à « ${question} ».`,
      books: [
        {
          id: HOBBIT_BD.id,
          libraryId: HOBBIT_BD.libraryId,
          libraryName: "BD",
          title: HOBBIT_BD.title,
          author: HOBBIT_BD.author,
          status: HOBBIT_BD.status,
          rating: HOBBIT_BD.rating,
          locationLabel: null,
          loan: null,
          reason: "Le titre demandé.",
        },
      ],
      externalBooks: [],
      generatedBy: "local",
      scope: { libraryCount: 2, bookCount: 2 },
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Bibliothécaire" }));
    const assistant = await screen.findByRole("dialog", { name: "Le bibliothécaire" });
    await user.type(within(assistant).getByLabelText("Votre question"), "Où est Le Hobbit ?");
    await user.click(within(assistant).getByRole("button", { name: "Envoyer la question" }));
    const card = await within(assistant).findByRole("button", { name: /Le Hobbit/ });
    await user.click(card);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Le bibliothécaire" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeInTheDocument();
    expect(await screen.findByRole("dialog", { name: "Le Hobbit" })).toBeInTheDocument();
    expect(fake.calls.bookLists).toEqual(["l1", "l2"]);
  });

  it("préremplit le formulaire d’ajout pour un livre hors bibliothèque", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    fake.api.askAssistant = async () => ({
      answer: "Les Fourmis est une notice externe.",
      books: [],
      externalBooks: [
        {
          id: "external-1",
          title: "Les Fourmis",
          author: "Bernard Werber",
          isbn: "9782253067377",
          description: "Un roman où les fourmis ont une civilisation.",
          tags: ["roman", "science-fiction"],
          cover: null,
          source: "Open Library",
          reason: "Le titre correspond.",
        },
      ],
      generatedBy: "local",
      scope: { libraryCount: 1, bookCount: 1 },
    });
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });
    await user.click(screen.getByRole("button", { name: "Bibliothécaire" }));
    const assistant = await screen.findByRole("dialog", { name: "Le bibliothécaire" });
    await user.type(within(assistant).getByLabelText("Votre question"), "Tu connais Les Fourmis ?");
    await user.click(within(assistant).getByRole("button", { name: "Envoyer la question" }));
    expect(await within(assistant).findByText("Le titre correspond.")).toBeInTheDocument();
    await user.click(
      await within(assistant).findByRole("button", { name: /Ajouter à ma bibliothèque/ }),
    );

    const dialog = await screen.findByRole("dialog", { name: "Ajouter un livre" });
    expect(within(dialog).getByLabelText("Titre")).toHaveValue("Les Fourmis");
    expect(within(dialog).getByLabelText("Auteur")).toHaveValue("Bernard Werber");
    expect(within(dialog).getByLabelText("ISBN")).toHaveValue("9782253067377");
    expect(selectedTags(dialog)).toEqual(["roman", "science-fiction"]);
    await user.click(within(dialog).getByRole("button", { name: "Ajouter le livre" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Ajouter un livre" }),
      ).not.toBeInTheDocument(),
    );
    expect(fake.calls.creates[0]?.payload).toMatchObject({
      title: "Les Fourmis",
      author: "Bernard Werber",
      isbn: "9782253067377",
      description: "Un roman où les fourmis ont une civilisation.",
      tags: ["roman", "science-fiction"],
    });
  });
});

describe("App — navigation desktop et thème", () => {
  it("choisit le thème depuis Réglages et met à jour l'illustration du header", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    expect(
      screen.getByRole("img", { name: /fauteuil de lecture, un livre ouvert et une lampe/ }),
    ).toHaveAttribute("src", "/theme-art/carnet.svg");
    await user.click(screen.getByRole("button", { name: "Réglages" }));
    const settings = await screen.findByRole("dialog", { name: "Réglages" });
    await user.click(within(settings).getByRole("button", { name: "Clair Base claire" }));
    expect(document.documentElement.dataset.theme).toBe("clair");
    expect(
      within(settings).getByRole("button", { name: "Clair Base claire" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(window.localStorage.getItem(themeStorageKey(USER.id)) ?? "{}")).toMatchObject({
      activeThemeId: "clair",
    });
    await user.click(within(settings).getByRole("button", { name: "Fermer" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Réglages" })).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("img", { name: /fenêtre lumineuse, une plante et des livres/ }),
    ).toHaveAttribute("src", "/theme-art/clair.svg");
  });
});

describe("App — réglages par sujet", () => {
  it("gère les tags et ouvre les membres depuis Réglages", async () => {
    const user = userEvent.setup();
    const fake = createFakeApi([DUNE, PESTE, HOBBIT]);
    render(<App api={fake.api} />);
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("button", { name: "Réglages" }));
    let settings = await screen.findByRole("dialog", { name: "Réglages" });
    await user.click(within(settings).getByRole("button", { name: "Tags" }));
    const tags = await screen.findByRole("dialog", { name: "Tags" });
    expect(within(tags).getByText("roman")).toBeInTheDocument();
    await user.click(within(tags).getByRole("button", { name: "Renommer le tag roman" }));
    const input = within(tags).getByLabelText("Nouveau nom pour le tag roman");
    await user.clear(input);
    await user.type(input, "fiction");
    await user.click(within(tags).getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(fake.calls.updates).toHaveLength(3));
    expect(fake.calls.updates.map((entry) => entry.payload)).toEqual([
      { tags: ["fiction", "science-fiction", "aventure"] },
      { tags: ["fiction", "classique"] },
      { tags: ["fiction", "fantasy"] },
    ]);
    expect(await within(tags).findByText("Le tag roman a été renommé en fiction.")).toBeInTheDocument();

    await user.click(within(tags).getByRole("button", { name: "Fermer" }));
    await user.click(screen.getByRole("button", { name: "Réglages" }));
    settings = await screen.findByRole("dialog", { name: "Réglages" });
    await user.click(within(settings).getByRole("button", { name: "Membres et invitations" }));
    const members = await screen.findByRole("dialog", { name: "Membres et invitations" });
    expect(await within(members).findByText("Albert Camus")).toBeInTheDocument();
    expect(within(members).getByText("Carnet privé")).toBeInTheDocument();
    await user.click(within(members).getByRole("button", { name: "Gérer les membres de Mon carnet" }));
    expect(await screen.findByRole("dialog", { name: "Partager «\u00A0Mon carnet\u00A0»" })).toBeInTheDocument();
  });
});
