const ISBN_PATTERN = /^(?:\d{9}[\dXx]|\d{13})$/;

/** Retourne l'ISBN compact (sans tirets ni espaces) s'il est valide, sinon null. */
export function normalizedIsbnQuery(query: string): string | null {
  const compact = query.replace(/[-\s]/g, "");
  return ISBN_PATTERN.test(compact) ? compact.toUpperCase() : null;
}
