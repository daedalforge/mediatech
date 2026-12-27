const ISBN10_PATTERN = /^\d{9}[\dX]$/;
const ISBN13_PATTERN = /^\d{13}$/;

/** Retire les séparateurs usuels et met la clé ISBN-10 en majuscule. */
export function compactIsbn(value: string): string {
  return value.replace(/[-\s]/g, "").toUpperCase();
}

function isValidIsbn10Checksum(compact: string): boolean {
  let sum = 0;
  for (let index = 0; index < 10; index += 1) {
    const character = compact.charAt(index);
    const digit = character === "X" ? 10 : Number(character);
    sum += digit * (10 - index);
  }
  return sum % 11 === 0;
}

function isValidIsbn13Checksum(compact: string): boolean {
  let sum = 0;
  for (let index = 0; index < 12; index += 1) {
    sum += Number(compact.charAt(index)) * (index % 2 === 0 ? 1 : 3);
  }
  return (10 - (sum % 10)) % 10 === Number(compact.charAt(12));
}

/** Un ISBN-13 commence par 978 ou 979 ; 979-0 est réservé aux ISMN, pas aux livres. */
function hasIsbn13Prefix(compact: string): boolean {
  return compact.startsWith("978") || (compact.startsWith("979") && compact.charAt(3) !== "0");
}

/** Indique si la valeur est un ISBN-10 complet à la clé de contrôle valide. */
export function isValidIsbn10(value: string): boolean {
  const compact = compactIsbn(value);
  return ISBN10_PATTERN.test(compact) && isValidIsbn10Checksum(compact);
}

/** Indique si la valeur est un ISBN-13 complet, préfixé 978/979, à la clé valide. */
export function isValidIsbn13(value: string): boolean {
  const compact = compactIsbn(value);
  return (
    ISBN13_PATTERN.test(compact) &&
    hasIsbn13Prefix(compact) &&
    isValidIsbn13Checksum(compact)
  );
}

/** Retourne l'ISBN compact (10 ou 13) s'il est valide, sinon null. */
export function normalizeIsbn(value: string): string | null {
  const compact = compactIsbn(value);
  if (ISBN10_PATTERN.test(compact) && isValidIsbn10Checksum(compact)) return compact;
  if (
    ISBN13_PATTERN.test(compact) &&
    hasIsbn13Prefix(compact) &&
    isValidIsbn13Checksum(compact)
  ) {
    return compact;
  }
  return null;
}

/**
 * Convertit un ISBN-13 en ISBN-10 lorsqu'il commence par 978 et que sa clé est valide.
 * Les ISBN-13 en 979 n'ont pas d'équivalent ISBN-10.
 */
export function isbn10FromIsbn13(value: string): string | null {
  const compact = compactIsbn(value);
  if (!isValidIsbn13(compact) || !compact.startsWith("978")) return null;
  const body = compact.slice(3, 12);
  let sum = 0;
  for (let index = 0; index < 9; index += 1) {
    sum += Number(body.charAt(index)) * (10 - index);
  }
  const check = (11 - (sum % 11)) % 11;
  return `${body}${check === 10 ? "X" : String(check)}`;
}

/** Convertit un ISBN-10 à clé valide en ISBN-13. */
export function isbn13FromIsbn10(value: string): string | null {
  const compact = compactIsbn(value);
  if (!isValidIsbn10(compact)) return null;
  const body = `978${compact.slice(0, 9)}`;
  let sum = 0;
  for (let index = 0; index < 12; index += 1) {
    sum += Number(body.charAt(index)) * (index % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${body}${check}`;
}

/**
 * Convertit le code EAN-13 lu sur la caméra en ISBN-13.
 * Seuls les codes 978/979 valides sont acceptés comme ISBN.
 */
export function isbnFromBarcode(value: string): string | null {
  const compact = compactIsbn(value);
  if (
    ISBN13_PATTERN.test(compact) &&
    hasIsbn13Prefix(compact) &&
    isValidIsbn13Checksum(compact)
  ) {
    return compact;
  }
  return null;
}
