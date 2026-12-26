import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const SCRYPT_N = 32_768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const MAX_MEM = 64 * 1024 * 1024;
const HASH_SCHEME = "scrypt";

interface ScryptConfig {
  readonly n: number;
  readonly r: number;
  readonly p: number;
}

function derive(
  password: string,
  salt: Buffer,
  keyLength: number,
  config: ScryptConfig,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      keyLength,
      { N: config.n, r: config.r, p: config.p, maxmem: MAX_MEM },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      },
    );
  });
}

/** Hache un mot de passe avec scrypt et un sel aléatoire. Retourne un encodage autoportant. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, KEY_LENGTH, {
    n: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return [
    HASH_SCHEME,
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join("$");
}

interface ParsedHash {
  readonly config: ScryptConfig;
  readonly salt: Buffer;
  readonly key: Buffer;
}

function parseHash(encoded: string): ParsedHash | null {
  const parts = encoded.split("$");
  if (parts.length !== 6 || parts[0] !== HASH_SCHEME) return null;
  const [, rawN, rawR, rawP, rawSalt, rawKey] = parts;
  if (!rawN || !rawR || !rawP || !rawSalt || !rawKey) return null;
  if (![rawN, rawR, rawP].every((part) => /^\d+$/.test(part))) return null;
  const n = Number(rawN);
  const r = Number(rawR);
  const p = Number(rawP);
  if (!Number.isInteger(n) || n < 2048 || n > 1_048_576 || (n & (n - 1)) !== 0) return null;
  if (!Number.isInteger(r) || r < 1 || r > 32) return null;
  if (!Number.isInteger(p) || p < 1 || p > 16) return null;
  const salt = Buffer.from(rawSalt, "base64url");
  const key = Buffer.from(rawKey, "base64url");
  if (salt.length < 8 || salt.length > 64) return null;
  if (key.length < 32 || key.length > 128) return null;
  return { config: { n, r, p }, salt, key };
}

/** Vérifie un mot de passe contre un hash scrypt. Retourne `false` pour tout hash invalide. */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parsed = parseHash(encoded);
  if (!parsed) return false;
  try {
    const candidate = await derive(password, parsed.salt, parsed.key.length, parsed.config);
    return candidate.length === parsed.key.length && timingSafeEqual(candidate, parsed.key);
  } catch {
    return false;
  }
}

/**
 * Hash factice vérifié lorsqu'aucun compte ne correspond à l'email, afin de conserver
 * un temps de réponse comparable et de limiter l'énumération des comptes.
 */
export const DUMMY_PASSWORD_HASH =
  "scrypt$32768$8$1$H9F9REO3EmB32M0WZiSCsg$_oVrkSEcqpQqmsl60vXGoew5vxBZL70YIGaNsoDJNbUlh4E8fkGBNg0UTCiLINFRdx5UU-Cynq05ywkOTdDAAA";
