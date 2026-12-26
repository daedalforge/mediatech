import { createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE_NAME = "mediatech_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Seul le hash du jeton est stocké en base ; le jeton brut reste dans le cookie. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Extrait le jeton de session d'un en-tête Cookie, sans dépendance externe. */
export function parseSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    if (name !== SESSION_COOKIE_NAME) continue;
    const value = part.slice(separator + 1).trim();
    return value === "" ? null : value;
  }
  return null;
}

function cookieAttributes(secure: boolean): string {
  return secure ? "Path=/; HttpOnly; SameSite=Lax; Secure" : "Path=/; HttpOnly; SameSite=Lax";
}

export function sessionCookieHeader(token: string, secure: boolean): string {
  return `${SESSION_COOKIE_NAME}=${token}; ${cookieAttributes(secure)}; Max-Age=${SESSION_TTL_SECONDS}`;
}

export function clearSessionCookieHeader(secure: boolean): string {
  return `${SESSION_COOKIE_NAME}=; ${cookieAttributes(secure)}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}
