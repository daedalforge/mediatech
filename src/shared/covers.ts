const ISBN_PATTERN = /^(?:\d{9}[\dXx]|\d{13})$/;
const COVER_UPLOAD_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

/** Formats d'image acceptés pour les couvertures, côté serveur comme côté interface. */
export const ALLOWED_COVER_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export type CoverContentType = (typeof ALLOWED_COVER_CONTENT_TYPES)[number];

/** Taille maximale d'une image de couverture (2 Mo). */
export const MAX_COVER_BYTES = 2_000_000;

/** Préfixe des couvertures servies par le cache local. */
export const COVER_PATH_PREFIX = "/api/covers/isbn/";

/** Préfixe des couvertures téléversées et stockées par l'application. */
export const COVER_UPLOAD_PATH_PREFIX = "/api/covers/uploads/";

/** Retourne l'ISBN compact (sans tirets ni espaces) s'il est valide, sinon null. */
export function compactIsbn(value: string): string | null {
  const compact = value.replace(/[-\s]/g, "");
  return ISBN_PATTERN.test(compact) ? compact.toUpperCase() : null;
}

/** URL locale d'une couverture par ISBN, ou null si l'ISBN est invalide. */
export function coverUrlForIsbn(isbn: string): string | null {
  const compact = compactIsbn(isbn);
  return compact === null ? null : `${COVER_PATH_PREFIX}${compact}`;
}

/** URL locale d'une couverture téléversée. */
export function coverUrlForUpload(id: string): string {
  return `${COVER_UPLOAD_PATH_PREFIX}${id}`;
}

/** Retourne l'identifiant d'une couverture téléversée, ou null si l'URL n'en est pas une. */
export function coverUploadIdFromUrl(value: string): string | null {
  if (!value.startsWith(COVER_UPLOAD_PATH_PREFIX)) return null;
  const id = value.slice(COVER_UPLOAD_PATH_PREFIX.length);
  return COVER_UPLOAD_ID_PATTERN.test(id) ? id : null;
}

/** Vrai si la valeur est une couverture locale contrôlée par l'application. */
export function isLocalCoverUrl(value: string): boolean {
  if (value.startsWith(COVER_PATH_PREFIX)) {
    return ISBN_PATTERN.test(value.slice(COVER_PATH_PREFIX.length));
  }
  return coverUploadIdFromUrl(value) !== null;
}

/** Vrai si la valeur est stockable comme couverture : URL http(s) ou couverture locale. */
export function isAllowedCoverReference(value: string): boolean {
  if (isLocalCoverUrl(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** Vrai si le type MIME fait partie des formats acceptés. */
export function isAllowedCoverContentType(value: string): value is CoverContentType {
  return (ALLOWED_COVER_CONTENT_TYPES as readonly string[]).includes(value);
}

/**
 * Détecte le format d'une image par sa signature binaire, sans faire confiance au type déclaré.
 * Retourne null si les octets ne correspondent à aucun format accepté.
 */
export function detectCoverContentType(data: Uint8Array): CoverContentType | null {
  const bytes = data;
  if (bytes.length === 0) return null;
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}
