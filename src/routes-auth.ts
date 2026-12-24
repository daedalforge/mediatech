import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { getDb } from "./db.js";

const SESSION_COOKIE = "session";
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

declare module "fastify" {
  interface FastifyRequest {
    user?: { id: string; email: string };
  }
}

function getSessionSecret(): string {
  const secret = process.env["MEDIATECH_SESSION_SECRET"];
  if (secret === undefined || secret.length < 32) {
    throw new Error("MEDIATECH_SESSION_SECRET must be set (>= 32 chars)");
  }
  return secret;
}

function sign(value: string): string {
  return createHmac("sha256", getSessionSecret()).update(value).digest("hex");
}

function verify(value: string, signature: string): boolean {
  const expected = Buffer.from(sign(value));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env["MEDIATECH_SECURE_COOKIES"] === "1",
    maxAge: maxAgeSeconds,
  };
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post("/api/auth/signup", async (req, rep) => {
    const body = req.body as { email?: unknown; password?: unknown };
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!isEmail(email)) return rep.code(400).send({ error: "invalid email" });
    if (password.length < 8)
      return rep.code(400).send({ error: "password must be >= 8 characters" });
    const { createUser, findUserByEmail, hashPassword } = await import(
      "./auth.js"
    );
    if (findUserByEmail(email) !== undefined)
      return rep.code(409).send({ error: "email already registered" });
    const user = createUser(email, await hashPassword(password));
    void user;
    rep.code(201).send({ ok: true });
  });

  app.post("/api/auth/login", async (req, rep) => {
    const body = req.body as { email?: unknown; password?: unknown };
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const { findUserByEmail, verifyPassword, createSession } = await import(
      "./auth.js"
    );
    const user = findUserByEmail(email);
    if (user === undefined) return rep.code(401).send({ error: "invalid credentials" });
    if (!(await verifyPassword(user.password_hash, password)))
      return rep.code(401).send({ error: "invalid credentials" });
    const token = createSession(user.id);
    void rep.setCookie(SESSION_COOKIE, token, sessionCookieOptions(MAX_AGE_SECONDS));
    rep.send({ ok: true, user: { id: user.id, email: user.email } });
  });

  app.post("/api/auth/logout", async (req, rep) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token !== undefined) {
      const { deleteSession } = await import("./auth.js");
      deleteSession(token);
    }
    void rep.clearCookie(SESSION_COOKIE, { path: "/" });
    rep.send({ ok: true });
  });

  app.get("/api/auth/me", { preHandler: requireAuth }, async (req, rep) => {
    rep.send({ user: req.user });
  });
}

export async function requireAuth(
  req: FastifyRequest,
  rep: FastifyReply,
): Promise<void> {
  const token = req.cookies[SESSION_COOKIE];
  if (token === undefined) {
    return rep.code(401).send({ error: "not authenticated" });
  }
  const { findSessionUser } = await import("./auth.js");
  const user = findSessionUser(token);
  if (user === undefined) {
    return rep.code(401).send({ error: "not authenticated" });
  }
  req.user = user;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*$/.test(value);
}