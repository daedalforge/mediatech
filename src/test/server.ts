import type { FastifyInstance } from "fastify";
import type { AuthConfig } from "../server/auth.js";
import { SqliteAuthRepository } from "../server/accounts/repository.js";
import { AccountsService } from "../server/accounts/service.js";
import { buildApp } from "../server/app.js";
import { SqliteBooksRepository } from "../server/books/repository.js";
import { openDatabase, type SqliteDatabase } from "../server/db/database.js";
import { migrate } from "../server/db/migrations.js";
import { SqliteLibrariesRepository } from "../server/libraries/repository.js";
import { SqliteLocationsRepository } from "../server/locations/repository.js";
import { SqliteLoansRepository } from "../server/loans/repository.js";
import {
  SqliteCoverCacheRepository,
  SqliteCoverUploadRepository,
} from "../server/covers/repository.js";
import { CoverService, type CoverFetch } from "../server/covers/service.js";
import { CoverUploadService } from "../server/covers/upload.js";
import type { MetadataProvider } from "../server/metadata/provider.js";
import type { AssistantGenerator } from "../server/assistant/provider.js";
import type { AssistantTranscriber } from "../server/assistant/transcription.js";
import type { AssistantVisionReader } from "../server/assistant/vision.js";
import { SqliteThemesRepository } from "../server/themes/repository.js";
import type { User } from "../domain/types.js";

export interface TestServerOptions {
  readonly today?: () => string;
  readonly now?: () => Date;
  readonly metadata?: MetadataProvider;
  readonly webDist?: string;
  readonly auth?: AuthConfig | null;
  readonly secureCookies?: boolean;
  readonly coverFetch?: CoverFetch;
  readonly assistantGenerator?: AssistantGenerator | null;
  readonly assistantTranscription?: AssistantTranscriber | null;
  readonly assistantVision?: AssistantVisionReader | null;
}

export interface TestServer {
  readonly app: FastifyInstance;
  readonly db: SqliteDatabase;
  readonly accounts: AccountsService;
  readonly themes: SqliteThemesRepository;
  readonly libraries: SqliteLibrariesRepository;
  readonly locations: SqliteLocationsRepository;
  readonly loans: SqliteLoansRepository;
  readonly covers: CoverService;
  readonly uploads: CoverUploadService;
  readonly books: SqliteBooksRepository;
  readonly close: () => Promise<void>;
}

export interface RegisteredAccount {
  readonly cookie: string;
  readonly user: User;
  readonly setCookie: string | undefined;
}

export function sessionCookie(setCookie: string | string[] | undefined): string | undefined {
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return header?.split(";")[0];
}

export function createTestServer(options: TestServerOptions = {}): TestServer {
  const db = openDatabase(":memory:");
  migrate(db);
  let nextId = 0;
  const newId = (): string => `id-${++nextId}`;
  const now = options.now ?? (() => new Date("2026-12-26T10:00:00.000Z"));
  const today = options.today ?? (() => "2026-12-26");
  const accounts = new AccountsService(new SqliteAuthRepository(db), { now, newId });
  const themes = new SqliteThemesRepository(db, now);
  const libraries = new SqliteLibrariesRepository(db);
  const locations = new SqliteLocationsRepository(db);
  const covers = new CoverService(new SqliteCoverCacheRepository(db), {
    now,
    ...(options.coverFetch ? { fetch: options.coverFetch } : {}),
  });
  const uploads = new CoverUploadService(new SqliteCoverUploadRepository(db), { now, newId });
  const books = new SqliteBooksRepository(db);
  const loans = new SqliteLoansRepository(db);
  const app = buildApp({
    books,
    libraries,
    locations,
    loans,
    covers,
    uploads,
    accounts,
    themes,
    metadata: options.metadata ?? { search: async () => [] },
    today,
    now,
    newId,
    assistantGenerator: options.assistantGenerator ?? null,
    assistantTranscription: options.assistantTranscription ?? null,
    assistantVision: options.assistantVision ?? null,
    secureCookies: options.secureCookies ?? false,
    ...(options.webDist ? { webDist: options.webDist } : {}),
    ...(options.auth ? { auth: options.auth } : {}),
  });
  return {
    app,
    db,
    accounts,
    themes,
    libraries,
    locations,
    loans,
    covers,
    uploads,
    books,
    close: async () => {
      await app.close();
      db.close();
    },
  };
}

export async function registerAccount(
  server: TestServer,
  overrides: Partial<{ displayName: string; email: string; password: string }> = {},
): Promise<RegisteredAccount> {
  const response = await server.app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: {
      displayName: overrides.displayName ?? "Albert Camus",
      email: overrides.email ?? "albert@exemple.fr",
      password: overrides.password ?? "mot-de-passe-solide",
    },
  });
  if (response.statusCode !== 201) {
    throw new Error(`Inscription de test impossible (${response.statusCode}) : ${response.body}`);
  }
  const setCookie = response.headers["set-cookie"];
  const cookie = sessionCookie(setCookie);
  if (!cookie) throw new Error("Cookie de session absent après inscription.");
  const body = response.json() as { user: User };
  return { cookie, user: body.user, setCookie: Array.isArray(setCookie) ? setCookie[0] : setCookie };
}

export async function createLibraryForTest(
  server: TestServer,
  cookie: string,
  name: string,
): Promise<{ id: string; name: string; ownerId: string; createdAt: string }> {
  const response = await server.app.inject({
    method: "POST",
    url: "/api/libraries",
    headers: { cookie },
    payload: { name },
  });
  if (response.statusCode !== 201) {
    throw new Error(`Création de bibliothèque impossible (${response.statusCode}) : ${response.body}`);
  }
  return response.json() as { id: string; name: string; ownerId: string; createdAt: string };
}
