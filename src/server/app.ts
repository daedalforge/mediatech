import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { registerAccountGuard } from "./accounts/guard.js";
import { registerAccountRoutes } from "./accounts/routes.js";
import type { AccountsService } from "./accounts/service.js";
import { basicAuthChallenge, hasValidCredentials, type AuthConfig } from "./auth.js";
import { registerAssistantRoutes } from "./assistant/routes.js";
import { AssistantService } from "./assistant/service.js";
import type { AssistantGenerator } from "./assistant/provider.js";
import type { AssistantTranscriber } from "./assistant/transcription.js";
import type { AssistantVisionReader } from "./assistant/vision.js";
import { registerBookRoutes } from "./books/routes.js";
import { registerCoverRoutes } from "./covers/routes.js";
import type { CoverService } from "./covers/service.js";
import type { CoverUploadService } from "./covers/upload.js";
import type { BooksStore } from "./books/repository.js";
import type { LibrariesStore } from "./libraries/repository.js";
import { registerLibraryRoutes } from "./libraries/routes.js";
import { registerLocationRoutes } from "./locations/routes.js";
import type { LocationsStore } from "./locations/repository.js";
import type { LoansStore } from "./loans/repository.js";
import { registerLoanRoutes } from "./loans/routes.js";
import { registerMetadataRoutes } from "./metadata/routes.js";
import type { MetadataProvider } from "./metadata/provider.js";
import type { ThemesStore } from "./themes/repository.js";
import { registerThemeRoutes } from "./themes/routes.js";

function clientErrorStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("statusCode" in error)) return null;
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  return typeof statusCode === "number" && statusCode >= 400 && statusCode < 500 ? statusCode : null;
}

export interface BuildAppOptions {
  readonly books: BooksStore;
  readonly libraries: LibrariesStore;
  readonly locations: LocationsStore;
  readonly loans: LoansStore;
  readonly covers: CoverService;
  readonly uploads: CoverUploadService;
  readonly accounts: AccountsService;
  readonly themes: ThemesStore;
  readonly metadata: MetadataProvider;
  readonly today: () => string;
  readonly now: () => Date;
  readonly newId: () => string;
  readonly webDist?: string;
  readonly logger?: boolean;
  readonly secureCookies?: boolean | undefined;
  readonly auth?: AuthConfig | null;
  readonly assistantGenerator?: AssistantGenerator | null;
  readonly assistantTranscription?: AssistantTranscriber | null;
  readonly assistantVision?: AssistantVisionReader | null;
}

/** Construit l'application HTTP sans l'écouter (utilisable dans les tests). */
export function buildApp(options: BuildAppOptions): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });

  app.setErrorHandler((error, request, reply) => {
    request.log.error(error);
    const statusCode = clientErrorStatus(error) ?? 500;
    return reply
      .code(statusCode)
      .send({ error: statusCode === 500 ? "Erreur interne du serveur." : "Requête invalide." });
  });

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith("/api/")) {
      return reply.code(404).send({ error: "Route API introuvable." });
    }
    return reply.code(404).type("text/plain").send("Page introuvable.");
  });

  if (options.auth) {
    const auth = options.auth;
    app.addHook("onRequest", async (request, reply) => {
      const path = request.url.split("?")[0];
      if (path === "/api/health") return;
      if (hasValidCredentials(request.headers.authorization, auth)) return;
      reply.header("www-authenticate", basicAuthChallenge()).code(401).send({ error: "Authentification requise." });
    });
  }

  const secureCookies = options.secureCookies ?? false;
  registerAccountGuard(app, { accounts: options.accounts, secureCookies });
  app.get("/api/health", async () => ({ status: "ok" }));
  registerAccountRoutes(app, { accounts: options.accounts, secureCookies });
  registerThemeRoutes(app, { themes: options.themes });
  registerLibraryRoutes(app, {
    libraries: options.libraries,
    accounts: options.accounts,
    now: options.now,
    newId: options.newId,
  });
  registerCoverRoutes(app, {
    covers: options.covers,
    uploads: options.uploads,
    libraries: options.libraries,
  });
  registerLocationRoutes(app, {
    libraries: options.libraries,
    locations: options.locations,
    now: options.now,
    newId: options.newId,
  });
  registerBookRoutes(app, {
    books: options.books,
    libraries: options.libraries,
    locations: options.locations,
    uploads: options.uploads,
    today: options.today,
    newId: options.newId,
  });
  registerLoanRoutes(app, {
    books: options.books,
    libraries: options.libraries,
    loans: options.loans,
    today: options.today,
    newId: options.newId,
  });
  registerMetadataRoutes(app, { metadata: options.metadata });
  const assistant = new AssistantService({
    books: options.books,
    libraries: options.libraries,
    locations: options.locations,
    loans: options.loans,
    today: options.today,
    generator: options.assistantGenerator ?? null,
    metadata: options.metadata,
  });
  registerAssistantRoutes(app, {
    assistant,
    transcription: options.assistantTranscription ?? null,
    vision: options.assistantVision ?? null,
  });

  if (options.webDist) {
    const root = resolve(options.webDist);
    if (existsSync(root)) {
      void app.register(fastifyStatic, { root });
    }
  }

  return app;
}
