const ISBN_PATTERN = /^(?:\d{9}[\dXx]|\d{13})$/;

/** Préfixe des couvertures servies par le cache local. */
export const COVER_PATH_PREFIX = "/api/covers/isbn/";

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

/** Vrai si la valeur est une couverture locale contrôlée par l'application. */
export function isLocalCoverUrl(value: string): boolean {
  if (!value.startsWith(COVER_PATH_PREFIX)) return false;
  return ISBN_PATTERN.test(value.slice(COVER_PATH_PREFIX.length));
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
