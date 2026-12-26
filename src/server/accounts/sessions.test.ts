import { describe, expect, it } from "vitest";
import {
  clearSessionCookieHeader,
  generateSessionToken,
  hashSessionToken,
  parseSessionCookie,
  sessionCookieHeader,
  SESSION_TTL_SECONDS,
} from "./sessions.js";

describe("jetons de session", () => {
  it("génère un jeton opaque long et ne stocke que son hash", () => {
    const token = generateSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(generateSessionToken()).not.toBe(token);
    const hash = hashSessionToken(token);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toBe(token);
    expect(hashSessionToken(token)).toBe(hash);
  });
});

describe("cookie de session", () => {
  it("extrait le jeton parmi d'autres cookies", () => {
    expect(parseSessionCookie("theme=dark; mediatech_session=abc123; lang=fr")).toBe("abc123");
    expect(parseSessionCookie("mediatech_session=abc=123")).toBe("abc=123");
    expect(parseSessionCookie("mediatech_session=abc123")).toBe("abc123");
  });

  it("retourne null sans jeton valide", () => {
    expect(parseSessionCookie(undefined)).toBeNull();
    expect(parseSessionCookie("")).toBeNull();
    expect(parseSessionCookie("theme=dark")).toBeNull();
    expect(parseSessionCookie("mediatech_session=")).toBeNull();
    expect(parseSessionCookie("mediatech_session")).toBeNull();
  });

  it("construit un cookie HttpOnly SameSite=Lax, Secure en production", () => {
    const insecure = sessionCookieHeader("tok", false);
    expect(insecure).toContain("mediatech_session=tok");
    expect(insecure).toContain("HttpOnly");
    expect(insecure).toContain("SameSite=Lax");
    expect(insecure).toContain(`Max-Age=${SESSION_TTL_SECONDS}`);
    expect(insecure).not.toContain("Secure");

    const secure = sessionCookieHeader("tok", true);
    expect(secure).toContain("Secure");

    const cleared = clearSessionCookieHeader(true);
    expect(cleared).toContain("mediatech_session=");
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).toContain("Secure");
  });
});
