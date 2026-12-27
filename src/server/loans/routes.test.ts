import { afterEach, describe, expect, it } from "vitest";
import type { LoanView } from "../../domain/types.js";
import {
  createLibraryForTest,
  createTestServer,
  registerAccount,
  type TestServer,
} from "../../test/server.js";

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

interface TestContext {
  readonly server: TestServer;
  readonly cookie: string;
  readonly libraryId: string;
  readonly today: { value: string };
}

async function setup(): Promise<TestContext> {
  const today = { value: "2026-12-25" };
  server = createTestServer({ today: () => today.value });
  const account = await registerAccount(server);
  const libraries = await server.app.inject({
    method: "GET",
    url: "/api/libraries",
    headers: { cookie: account.cookie },
  });
  const libraryId = (libraries.json() as Array<{ id: string }>)[0]?.id;
  if (!libraryId) throw new Error("Bibliothèque de test absente.");
  return { server, cookie: account.cookie, libraryId, today };
}

async function seedBook(context: TestContext, title = "Dune"): Promise<string> {
  const response = await context.server.app.inject({
    method: "POST",
    url: `/api/libraries/${context.libraryId}/books`,
    headers: { cookie: context.cookie },
    payload: { title },
  });
  expect(response.statusCode).toBe(201);
  return (response.json() as { id: string }).id;
}

function loansUrl(context: TestContext, bookId?: string, loanId?: string): string {
  if (bookId === undefined) return `/api/libraries/${context.libraryId}/loans`;
  const base = `/api/libraries/${context.libraryId}/books/${bookId}/loans`;
  return loanId === undefined ? base : `${base}/${loanId}`;
}

async function postLoan(
  context: TestContext,
  bookId: string,
  payload: Record<string, unknown>,
) {
  return context.server.app.inject({
    method: "POST",
    url: loansUrl(context, bookId),
    headers: { cookie: context.cookie },
    payload,
  });
}

async function listLoans(context: TestContext) {
  const response = await context.server.app.inject({
    method: "GET",
    url: loansUrl(context),
    headers: { cookie: context.cookie },
  });
  expect(response.statusCode).toBe(200);
  return response.json() as { today: string; loans: LoanView[] };
}

describe("API /api/libraries/:libraryId/loans", () => {
  it("crée un prêt, le liste avec son état et recalcule l'échéance", async () => {
    const context = await setup();
    const dune = await seedBook(context, "Dune");
    const peste = await seedBook(context, "La Peste");

    const created = await postLoan(context, dune, {
      direction: "lent",
      counterparty: "  Marie   Curie ",
      dueOn: "2027-01-10",
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      bookId: dune,
      direction: "lent",
      counterparty: "Marie Curie",
      loanedOn: "2026-12-25",
      dueOn: "2027-01-10",
      returnedOn: null,
      state: "active",
    });

    const overdue = await postLoan(context, peste, {
      direction: "borrowed",
      counterparty: "Paul",
      loanedOn: "2026-12-01",
      dueOn: "2026-12-20",
    });
    expect(overdue.statusCode).toBe(201);
    expect(overdue.json()).toMatchObject({ state: "overdue", loanedOn: "2026-12-01" });

    const listed = await listLoans(context);
    expect(listed.today).toBe("2026-12-25");
    expect(listed.loans.map((loan) => loan.bookId)).toEqual([dune, peste]);
    expect(listed.loans.map((loan) => loan.state)).toEqual(["active", "overdue"]);

    context.today.value = "2027-01-11";
    const later = await listLoans(context);
    expect(later.today).toBe("2027-01-11");
    expect(later.loans.map((loan) => loan.state)).toEqual(["overdue", "overdue"]);
  });

  it("accepte les dates explicites et refuse les données invalides", async () => {
    const context = await setup();
    const bookId = await seedBook(context);

    const explicit = await postLoan(context, bookId, {
      direction: "lent",
      counterparty: "Marie",
      loanedOn: "2026-12-01",
      dueOn: null,
    });
    expect(explicit.statusCode).toBe(201);
    expect(explicit.json()).toMatchObject({ loanedOn: "2026-12-01", dueOn: null });

    const responses = await Promise.all([
      postLoan(context, bookId, { direction: "lent", counterparty: "Paul" }),
      postLoan(context, bookId, { direction: "other", counterparty: "Paul" }),
      postLoan(context, bookId, { direction: "lent", counterparty: "   " }),
      postLoan(context, bookId, { direction: "lent", counterparty: "Paul", loanedOn: "2026-02-30" }),
      postLoan(context, bookId, {
        direction: "lent",
        counterparty: "Paul",
        loanedOn: "2026-12-10",
        dueOn: "2026-12-09",
      }),
      postLoan(context, bookId, {
        direction: "lent",
        counterparty: "Paul",
        unknown: true,
      }),
    ]);
    expect(responses[0]?.statusCode).toBe(409);
    for (const response of responses.slice(1)) {
      expect(response.statusCode).toBe(400);
      expect(response.json()).toHaveProperty("error");
    }
  });

  it("refuse un second prêt actif puis l'accepte après le retour", async () => {
    const context = await setup();
    const bookId = await seedBook(context);
    const first = await postLoan(context, bookId, { direction: "lent", counterparty: "Marie" });
    expect(first.statusCode).toBe(201);
    const firstLoan = first.json() as LoanView;

    const duplicate = await postLoan(context, bookId, { direction: "lent", counterparty: "Paul" });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json()).toEqual({ error: "Ce livre a déjà un prêt en cours." });

    const returned = await context.server.app.inject({
      method: "POST",
      url: loansUrl(context, bookId, firstLoan.id) + "/return",
      headers: { cookie: context.cookie },
    });
    expect(returned.statusCode).toBe(200);
    const second = await postLoan(context, bookId, { direction: "borrowed", counterparty: "Paul" });
    expect(second.statusCode).toBe(201);

    const listed = await listLoans(context);
    expect(listed.loans).toHaveLength(2);
  });

  it("modifie un prêt et refuse des dates incohérentes", async () => {
    const context = await setup();
    const bookId = await seedBook(context);
    const created = await postLoan(context, bookId, {
      direction: "lent",
      counterparty: "Marie",
      loanedOn: "2026-12-01",
      dueOn: "2027-01-01",
    });
    const loan = created.json() as LoanView;
    const url = loansUrl(context, bookId, loan.id);

    const updated = await context.server.app.inject({
      method: "PATCH",
      url,
      headers: { cookie: context.cookie },
      payload: {
        direction: "borrowed",
        counterparty: "  Paul  ",
        loanedOn: "2026-12-05",
        dueOn: null,
      },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({
      direction: "borrowed",
      counterparty: "Paul",
      loanedOn: "2026-12-05",
      dueOn: null,
      state: "active",
    });

    const inconsistent = await context.server.app.inject({
      method: "PATCH",
      url,
      headers: { cookie: context.cookie },
      payload: { loanedOn: "2026-12-10", dueOn: "2026-12-09" },
    });
    expect(inconsistent.statusCode).toBe(400);
    expect(inconsistent.json()).toEqual({ error: "Les dates du prêt sont incohérentes." });

    const empty = await context.server.app.inject({
      method: "PATCH",
      url,
      headers: { cookie: context.cookie },
      payload: {},
    });
    expect(empty.statusCode).toBe(400);

    const missing = await context.server.app.inject({
      method: "PATCH",
      url: loansUrl(context, bookId, "absent"),
      headers: { cookie: context.cookie },
      payload: { counterparty: "Paul" },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: "Prêt introuvable : absent." });

    await context.server.app.inject({
      method: "POST",
      url: `${url}/return`,
      headers: { cookie: context.cookie },
    });
    const afterReturn = await context.server.app.inject({
      method: "PATCH",
      url,
      headers: { cookie: context.cookie },
      payload: { loanedOn: "2026-12-26" },
    });
    expect(afterReturn.statusCode).toBe(400);
    expect(afterReturn.json()).toEqual({ error: "Les dates du prêt sont incohérentes." });
  });

  it("clôt un prêt à la date du jour et refuse un second retour", async () => {
    const context = await setup();
    const bookId = await seedBook(context);
    const created = await postLoan(context, bookId, {
      direction: "lent",
      counterparty: "Marie",
      loanedOn: "2026-12-01",
    });
    const loan = created.json() as LoanView;
    const url = `${loansUrl(context, bookId, loan.id)}/return`;
    const response = await context.server.app.inject({
      method: "POST",
      url,
      headers: { cookie: context.cookie },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ returnedOn: "2026-12-25", state: "returned" });

    const second = await context.server.app.inject({
      method: "POST",
      url,
      headers: { cookie: context.cookie },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json()).toEqual({ error: "Ce prêt est déjà rendu." });

    const futureBook = await seedBook(context, "Futur");
    const future = await postLoan(context, futureBook, {
      direction: "lent",
      counterparty: "Paul",
      loanedOn: "2027-01-01",
    });
    const futureLoan = future.json() as LoanView;
    const earlyReturn = await context.server.app.inject({
      method: "POST",
      url: `${loansUrl(context, futureBook, futureLoan.id)}/return`,
      headers: { cookie: context.cookie },
    });
    expect(earlyReturn.statusCode).toBe(400);
    expect(earlyReturn.json()).toEqual({
      error: "La date de retour ne peut pas précéder la date du prêt.",
    });
  });

  it("supprime un prêt et répond 404 ensuite", async () => {
    const context = await setup();
    const bookId = await seedBook(context);
    const created = await postLoan(context, bookId, { direction: "lent", counterparty: "Marie" });
    const loan = created.json() as LoanView;
    const url = loansUrl(context, bookId, loan.id);
    const deleted = await context.server.app.inject({
      method: "DELETE",
      url,
      headers: { cookie: context.cookie },
    });
    expect(deleted.statusCode).toBe(204);
    expect((await listLoans(context)).loans).toEqual([]);

    const again = await context.server.app.inject({
      method: "DELETE",
      url,
      headers: { cookie: context.cookie },
    });
    expect(again.statusCode).toBe(404);
    expect(again.json()).toEqual({ error: `Prêt introuvable : ${loan.id}.` });
  });

  it("cloisonne les prêts par bibliothèque et par compte", async () => {
    const context = await setup();
    const bookId = await seedBook(context);
    await postLoan(context, bookId, { direction: "lent", counterparty: "Marie" });

    const otherAccount = await registerAccount(context.server, {
      email: "camille@exemple.fr",
      displayName: "Camille",
    });
    const isolatedList = await context.server.app.inject({
      method: "GET",
      url: loansUrl(context),
      headers: { cookie: otherAccount.cookie },
    });
    expect(isolatedList.statusCode).toBe(404);
    expect(isolatedList.json()).toEqual({
      error: `Bibliothèque introuvable : ${context.libraryId}.`,
    });
    const isolatedCreate = await context.server.app.inject({
      method: "POST",
      url: loansUrl(context, bookId),
      headers: { cookie: otherAccount.cookie },
      payload: { direction: "lent", counterparty: "Paul" },
    });
    expect(isolatedCreate.statusCode).toBe(404);

    const secondLibrary = await createLibraryForTest(context.server, context.cookie, "Autre");
    const wrongLibrary = await context.server.app.inject({
      method: "GET",
      url: `/api/libraries/${secondLibrary.id}/loans`,
      headers: { cookie: context.cookie },
    });
    expect(wrongLibrary.json()).toEqual({ today: "2026-12-25", loans: [] });
    const wrongBook = await context.server.app.inject({
      method: "POST",
      url: `/api/libraries/${secondLibrary.id}/books/${bookId}/loans`,
      headers: { cookie: context.cookie },
      payload: { direction: "lent", counterparty: "Paul" },
    });
    expect(wrongBook.statusCode).toBe(404);
    expect(wrongBook.json()).toEqual({ error: `Livre introuvable : ${bookId}.` });

    const missingBook = await context.server.app.inject({
      method: "POST",
      url: loansUrl(context, "absent"),
      headers: { cookie: context.cookie },
      payload: { direction: "lent", counterparty: "Paul" },
    });
    expect(missingBook.statusCode).toBe(404);
    expect(missingBook.json()).toEqual({ error: "Livre introuvable : absent." });
  });

  it("partage les prêts entre les membres de la bibliothèque", async () => {
    const context = await setup();
    const bookId = await seedBook(context);
    const other = await registerAccount(context.server, {
      email: "camille@exemple.fr",
      displayName: "Camille",
    });
    const invitation = await context.server.app.inject({
      method: "POST",
      url: `/api/libraries/${context.libraryId}/invitations`,
      headers: { cookie: context.cookie },
      payload: { email: other.user.email },
    });
    expect(invitation.statusCode).toBe(201);
    const pending = await context.server.app.inject({
      method: "GET",
      url: "/api/invitations",
      headers: { cookie: other.cookie },
    });
    const invitationId = (pending.json() as Array<{ id: string }>)[0]?.id;
    if (!invitationId) throw new Error("Invitation de test absente.");
    const accepted = await context.server.app.inject({
      method: "POST",
      url: `/api/invitations/${invitationId}/accept`,
      headers: { cookie: other.cookie },
    });
    expect(accepted.statusCode).toBe(204);

    const memberCreate = await context.server.app.inject({
      method: "POST",
      url: loansUrl(context, bookId),
      headers: { cookie: other.cookie },
      payload: { direction: "lent", counterparty: "Paul" },
    });
    expect(memberCreate.statusCode).toBe(201);
    const memberLoan = memberCreate.json() as LoanView;

    const ownerList = await listLoans(context);
    expect(ownerList.loans.map((loan) => loan.id)).toEqual([memberLoan.id]);
    const memberReturn = await context.server.app.inject({
      method: "POST",
      url: `${loansUrl(context, bookId, memberLoan.id)}/return`,
      headers: { cookie: other.cookie },
    });
    expect(memberReturn.statusCode).toBe(200);
  });

  it("convertit une contrainte d'unicité en conflit et masque les autres pannes", async () => {
    const context = await setup();
    const bookId = await seedBook(context);
    const original = context.server.loans.insert.bind(context.server.loans);
    context.server.loans.insert = () => {
      const error = new Error("Contrainte.");
      (error as { code?: string }).code = "SQLITE_CONSTRAINT_UNIQUE";
      throw error;
    };
    const conflict = await postLoan(context, bookId, { direction: "lent", counterparty: "Marie" });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "Ce livre a déjà un prêt en cours." });

    context.server.loans.insert = () => {
      throw new Error("Panne interne.");
    };
    const failure = await postLoan(context, bookId, { direction: "lent", counterparty: "Marie" });
    expect(failure.statusCode).toBe(500);
    expect(failure.json()).toEqual({ error: "Erreur interne du serveur." });
    context.server.loans.insert = original;
  });
});
