import { describe, expect, it } from "vitest";
import { basicAuthChallenge, hasValidCredentials } from "./auth.js";

const auth = { username: "mediatech", password: "mot-de-passe" };

function header(credentials: string): string {
  return `Basic ${Buffer.from(credentials).toString("base64")}`;
}

describe("Basic Auth", () => {
  it("accepte les bons identifiants, y compris en Basic minuscule", () => {
    const credentials = header(`${auth.username}:${auth.password}`);
    expect(hasValidCredentials(credentials, auth)).toBe(true);
    expect(hasValidCredentials(credentials.replace("Basic", "basic"), auth)).toBe(true);
  });

  it("refuse un en-tête absent ou invalide", () => {
    expect(hasValidCredentials(undefined, auth)).toBe(false);
    expect(hasValidCredentials("", auth)).toBe(false);
    expect(hasValidCredentials("Bearer token", auth)).toBe(false);
    expect(hasValidCredentials("Basic", auth)).toBe(false);
    expect(hasValidCredentials("Basic ", auth)).toBe(false);
  });

  it("refuse de mauvais identifiants", () => {
    expect(hasValidCredentials(header("mediatech:incorrect"), auth)).toBe(false);
    expect(hasValidCredentials(header("autre:mot-de-passe"), auth)).toBe(false);
    expect(hasValidCredentials(header(""), auth)).toBe(false);
  });

  it("propose un challenge Basic", () => {
    expect(basicAuthChallenge()).toBe('Basic realm="Mediatech", charset="UTF-8"');
  });
});
