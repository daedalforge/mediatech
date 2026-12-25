import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { registerBookRoutes } from "./books/routes.js";
import type { BooksStore } from "./books/repository.js";
import { registerMetadataRoutes } from "./metadata/routes.js";
import type { MetadataProvider } from "./metadata/provider.js";

function clientErrorStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("statusCode" in error)) return null;
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  return typeof statusCode === "number" && statusCode >= 400 && statusCode < 500 ? statusCode : null;
}

export interface BuildAppOptions {
  readonly books: BooksStore;
  readonly metadata: MetadataProvider;
  readonly today: () => string;
  readonly newId: () => string;
  readonly webDist?: string;
  readonly logger?: boolean;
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

  app.get("/api/health", async () => ({ status: "ok" }));
  registerBookRoutes(app, { books: options.books, today: options.today, newId: options.newId });
  registerMetadataRoutes(app, { metadata: options.metadata });

  if (options.webDist) {
    const root = resolve(options.webDist);
    if (existsSync(root)) {
      void app.register(fastifyStatic, { root });
    }
  }

  return app;
}
