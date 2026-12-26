import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type SqliteDatabase } from "../db/database.js";
import { migrate } from "../db/migrations.js";
import { EmailTakenError, SqliteAuthRepository } from "./repository.js";
import { AccountError, AccountsService } from "./service.js";
import { hashSessionToken, SESSION_TTL_SECONDS } from "./sessions.js";

let db: SqliteDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function setup() {
  db = openDatabase(":memory:");
  migrate(db);
  let now = new Date("2026-01-01T10:00:00.000Z");
  let nextId = 0;
  const repository = new SqliteAuthRepository(db);
  const service = new AccountsService(repository, {
    now: () => now,
    newId: () => `id-${++nextId}`,
  });
  return {
    db,
    repository,
    service,
    advance: (milliseconds: number) => {
      now = new Date(now.getTime() + milliseconds);
    },
    now: () => now,
  };
}

describe("AccountsService.register", () => {
  it("crée un compte, sa bibliothèque par défaut et une session", async () => {
    const { db, repository, service, now } = setup();
    const result = await service.register({
      displayName: "  Albert   Camus ",
      email: "  Camus@Exemple.FR ",
      password: "mot-de-passe-solide",
    });
    expect(result.user).toEqual({
      id: "id-1",
      displayName: "Albert Camus",
      email: "camus@exemple.fr",
      createdAt: now().toISOString(),
    });
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(JSON.stringify(result)).not.toContain("mot-de-passe-solide");
    expect(JSON.stringify(result.user)).not.toContain("passwordHash");

    const stored = repository.findUserByEmail("camus@exemple.fr");
    expect(stored?.passwordHash).toMatch(/^scrypt\$/);
    expect(stored?.passwordHash).not.toContain("mot-de-passe-solide");
    expect(repository.findUserById(stored?.id ?? "")?.email).toBe("camus@exemple.fr");
    expect(repository.countUsers()).toBe(1);

    const libraries = db
      .prepare("SELECT owner_id, name FROM libraries")
      .all() as Array<{ owner_id: string; name: string }>;
    expect(libraries).toEqual([{ owner_id: "id-1", name: "Mon carnet" }]);

    const memberships = db
      .prepare("SELECT library_id, user_id, role FROM library_members")
      .all() as Array<{ library_id: string; user_id: string; role: string }>;
    expect(memberships).toEqual([{ library_id: "id-2", user_id: "id-1", role: "owner" }]);

    const sessions = db.prepare("SELECT token_hash, user_id, expires_at FROM sessions").all() as Array<{
      token_hash: string;
      user_id: string;
      expires_at: string;
    }>;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.token_hash).toBe(hashSessionToken(result.token));
    expect(sessions[0]?.token_hash).not.toBe(result.token);
    expect(sessions[0]?.user_id).toBe("id-1");
    expect(sessions[0]?.expires_at).toBe(
      new Date(now().getTime() + SESSION_TTL_SECONDS * 1000).toISOString(),
    );
    expect(service.authenticate(result.token)).toEqual(result.user);
  });

  it("retrouve un compte par son email sans exposer son mot de passe", async () => {
    const { service } = setup();
    await service.register({ displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" });
    expect(service.findUserByEmail("  ALBERT@EXEMPLE.FR ")).toEqual({
      id: "id-1",
      displayName: "Albert",
      email: "albert@exemple.fr",
      createdAt: "2026-01-01T10:00:00.000Z",
    });
    expect(service.findUserByEmail("inconnu@exemple.fr")).toBeNull();
  });

  it("refuse un email déjà utilisé, sans tenir compte de la casse", async () => {
    const { service } = setup();
    await service.register({ displayName: "Premier", email: "a@exemple.fr", password: "mot-de-passe" });
    await expect(
      service.register({ displayName: "Second", email: " A@EXEMPLE.FR ", password: "autre-mot-de-passe" }),
    ).rejects.toMatchObject({ name: "AccountError", code: "email_taken" });
  });

  it("rattache les livres orphelins au premier compte, puis plus jamais", async () => {
    const { db, service } = setup();
    db.prepare(
      "INSERT INTO books (id, title, type, status, rating, review, tags, added_on) VALUES ('legacy', 'Livre existant', 'novel', 'read', 4, 'Ancien avis', '[]', '2025-01-01')",
    ).run();

    await service.register({ displayName: "Premier", email: "premier@exemple.fr", password: "mot-de-passe" });
    const firstLibrary = db
      .prepare("SELECT id FROM libraries WHERE owner_id = 'id-1'")
      .get() as { id: string };
    const claimed = db.prepare("SELECT library_id FROM books WHERE id = 'legacy'").get() as {
      library_id: string;
    };
    expect(claimed.library_id).toBe(firstLibrary.id);
    expect(
      db
        .prepare("SELECT user_id, status, rating, review FROM book_reads WHERE book_id = 'legacy'")
        .get(),
    ).toEqual({ user_id: "id-1", status: "read", rating: 4, review: "Ancien avis" });

    db.prepare("UPDATE books SET library_id = NULL").run();
    await service.register({ displayName: "Second", email: "second@exemple.fr", password: "mot-de-passe" });
    const stillOrphan = db.prepare("SELECT library_id FROM books WHERE id = 'legacy'").get() as {
      library_id: string | null;
    };
    expect(stillOrphan.library_id).toBeNull();
  });
});

describe("AccountsService.login et sessions", () => {
  it("connecte avec le bon mot de passe et refuse les mauvais identifiants génériquement", async () => {
    const { service } = setup();
    await service.register({ displayName: "Albert", email: "albert@exemple.fr", password: "bon-mot-de-passe" });

    const result = await service.login({ email: "  ALBERT@exemple.fr ", password: "bon-mot-de-passe" });
    expect(result.user.email).toBe("albert@exemple.fr");
    expect(service.authenticate(result.token)?.email).toBe("albert@exemple.fr");

    for (const attempt of [
      { email: "albert@exemple.fr", password: "mauvais-mot-de-passe" },
      { email: "inconnu@exemple.fr", password: "bon-mot-de-passe" },
    ]) {
      await expect(service.login(attempt)).rejects.toMatchObject({
        name: "AccountError",
        code: "invalid_credentials",
        message: "Email ou mot de passe incorrect.",
      });
    }
  });

  it("invalide la session à la déconnexion et à l'expiration", async () => {
    const { service, advance, db } = setup();
    const result = await service.register({
      displayName: "Albert",
      email: "albert@exemple.fr",
      password: "mot-de-passe",
    });
    expect(service.authenticate(result.token)).not.toBeNull();
    service.logout(result.token);
    expect(service.authenticate(result.token)).toBeNull();

    const second = await service.login({ email: "albert@exemple.fr", password: "mot-de-passe" });
    advance(SESSION_TTL_SECONDS * 1000 + 1);
    expect(service.authenticate(second.token)).toBeNull();

    const third = await service.login({ email: "albert@exemple.fr", password: "mot-de-passe" });
    const remaining = db.prepare("SELECT COUNT(*) AS count FROM sessions").get() as { count: number };
    expect(remaining.count).toBe(1);
    expect(service.authenticate(third.token)).not.toBeNull();
  });

  it("retourne null pour un jeton inconnu ou vide", () => {
    const { service } = setup();
    expect(service.authenticate("")).toBeNull();
    expect(service.authenticate("jeton-inconnu")).toBeNull();
  });

  it("signale une erreur de compte pour une session inconnue", async () => {
    const { service } = setup();
    await service.register({ displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" });
    await expect(service.login({ email: "absent@exemple.fr", password: "mot-de-passe" })).rejects.toBeInstanceOf(
      AccountError,
    );
  });
});

describe("SqliteAuthRepository", () => {
  it("refuse un doublon d'email inséré directement dans le dépôt", async () => {
    const { repository, service } = setup();
    await service.register({ displayName: "Albert", email: "albert@exemple.fr", password: "mot-de-passe" });
    const user = {
      id: "autre",
      email: "albert@exemple.fr",
      displayName: "Autre",
      createdAt: "2026-01-01T10:00:00.000Z",
      passwordHash: "hash",
    };
    const library = {
      id: "l2",
      ownerId: "autre",
      name: "Mon carnet",
      createdAt: "2026-01-01T10:00:00.000Z",
    };
    expect(() => repository.createAccount({ user, library })).toThrow(EmailTakenError);
  });
});
