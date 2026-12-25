import { createHash, timingSafeEqual } from "node:crypto";

export interface AuthConfig {
  readonly username: string;
  readonly password: string;
}

/** En-tête renvoyé pour déclencher la boîte de dialogue Basic Auth du navigateur. */
export function basicAuthChallenge(): string {
  return 'Basic realm="Mediatech", charset="UTF-8"';
}

/** Vérifie un en-tête Basic Auth avec une comparaison à temps constant. */
export function hasValidCredentials(header: string | undefined, auth: AuthConfig): boolean {
  if (!header) return false;
  const match = /^Basic\s+(.+)$/i.exec(header.trim());
  const token = match?.[1];
  if (!token) return false;
  const decoded = Buffer.from(token, "base64").toString("utf8");
  const expected = createHash("sha256").update(`${auth.username}:${auth.password}`).digest();
  const actual = createHash("sha256").update(decoded).digest();
  return timingSafeEqual(actual, expected);
}
