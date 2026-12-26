import type { FastifyInstance, FastifyReply } from "fastify";
import { validationErrorMessage } from "../validation.js";
import { currentAccount } from "./guard.js";
import { loginSchema, registerSchema } from "./schemas.js";
import { AccountError, type AccountsService } from "./service.js";
import {
  clearSessionCookieHeader,
  parseSessionCookie,
  sessionCookieHeader,
} from "./sessions.js";

export interface AccountRoutesOptions {
  readonly accounts: AccountsService;
  readonly secureCookies: boolean;
}

function setSessionCookie(reply: FastifyReply, token: string, secure: boolean): void {
  reply.header("set-cookie", sessionCookieHeader(token, secure));
}

function handleAccountError(error: unknown, reply: FastifyReply): boolean {
  if (!(error instanceof AccountError)) return false;
  if (error.code === "email_taken") {
    void reply.code(409).send({ error: error.message });
  } else {
    void reply.code(401).send({ error: error.message });
  }
  return true;
}

export function registerAccountRoutes(app: FastifyInstance, options: AccountRoutesOptions): void {
  app.post("/api/auth/register", async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    try {
      const result = await options.accounts.register(parsed.data);
      setSessionCookie(reply, result.token, options.secureCookies);
      return reply.code(201).send({ user: result.user });
    } catch (error) {
      if (handleAccountError(error, reply)) return reply;
      throw error;
    }
  });

  app.post("/api/auth/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    try {
      const result = await options.accounts.login(parsed.data);
      setSessionCookie(reply, result.token, options.secureCookies);
      return reply.code(200).send({ user: result.user });
    } catch (error) {
      if (handleAccountError(error, reply)) return reply;
      throw error;
    }
  });

  app.post("/api/auth/logout", async (request, reply) => {
    const token = parseSessionCookie(request.headers.cookie);
    if (token) options.accounts.logout(token);
    reply.header("set-cookie", clearSessionCookieHeader(options.secureCookies));
    return reply.code(204).send();
  });

  app.get("/api/auth/me", async (request) => ({ user: currentAccount(request) }));
}
