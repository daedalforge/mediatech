import type { FastifyInstance, FastifyRequest } from "fastify";
import type { User } from "../../domain/types.js";
import type { AccountsService } from "./service.js";
import { clearSessionCookieHeader, parseSessionCookie } from "./sessions.js";

declare module "fastify" {
  interface FastifyRequest {
    account?: User;
  }
}

const PUBLIC_API_PATHS = new Set([
  "/api/health",
  "/api/auth/register",
  "/api/auth/login",
  "/api/auth/logout",
]);

export interface AccountGuardOptions {
  readonly accounts: AccountsService;
  readonly secureCookies: boolean;
}

/**
 * Exige une session locale pour toute route API hors healthcheck et authentification.
 * Les fichiers statiques restent publics afin que l'interface puisse afficher l'écran de connexion.
 */
export function registerAccountGuard(app: FastifyInstance, options: AccountGuardOptions): void {
  app.addHook("onRequest", async (request, reply) => {
    const path = request.url.split("?")[0] ?? request.url;
    if (!path.startsWith("/api/")) return;
    reply.header("cache-control", "no-store");
    if (PUBLIC_API_PATHS.has(path)) return;
    const token = parseSessionCookie(request.headers.cookie);
    const user = token ? options.accounts.authenticate(token) : null;
    if (!user) {
      if (token) reply.header("set-cookie", clearSessionCookieHeader(options.secureCookies));
      return reply.code(401).send({ error: "Authentification requise." });
    }
    request.account = user;
  });
}

/** Retourne le compte authentifié par le garde ; une route protégée ne peut pas s'exécuter sans lui. */
export function currentAccount(request: FastifyRequest): User {
  if (!request.account) throw new Error("Session authentifiée absente.");
  return request.account;
}
