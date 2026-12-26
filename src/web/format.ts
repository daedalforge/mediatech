import type { Book, ReadingStatus } from "../domain/types.js";

export type CoverBook = Pick<Book, "title" | "author" | "type" | "cover">;

const COVER_PALETTES = [
  { bg: "#2F4A63", fg: "#F2EEE4", accent: "#C9B78F" },
  { bg: "#6B2F36", fg: "#F4EAE1", accent: "#D8B9A0" },
  { bg: "#4A5436", fg: "#F1EFE3", accent: "#D8CCAA" },
  { bg: "#7C5A23", fg: "#FAF3E4", accent: "#EEDCB4" },
  { bg: "#573247", fg: "#F4EAF0", accent: "#D6B7C2" },
  { bg: "#5F5A51", fg: "#F5F1E8", accent: "#DED3C2" },
] as const;

const MONO_STOP = new Set([
  "le", "la", "les", "un", "une", "des", "du", "de", "d", "l",
  "au", "aux", "et", "a", "en", "the", "of",
]);

export function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toLowerCase();
}

export function statusKey(status: ReadingStatus): "toread" | "reading" | "read" {
  return status === "to-read" ? "toread" : status;
}

export function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() !== "" ? error.message : fallback;
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

export function quote(value: string): string {
  return `«\u00A0${value}\u00A0»`;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatFrDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "" : DATE_FORMATTER.format(date);
}

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatFrShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "" : SHORT_DATE_FORMATTER.format(date);
}

export function monogram(title: string): string {
  const words = title.replace(/[’']/g, " ").split(/\s+/);
  for (const word of words) {
    const cleaned = word.replace(/^[^\p{L}\p{N}]+/u, "");
    if (!cleaned || MONO_STOP.has(fold(cleaned))) continue;
    const first = Array.from(cleaned)[0];
    if (first) return first.toLocaleUpperCase("fr");
  }
  const first = Array.from(title.replace(/^[^\p{L}\p{N}]+/u, ""))[0];
  return first ? first.toLocaleUpperCase("fr") : "·";
}

export function coverPalette(book: CoverBook): { bg: string; fg: string; accent: string } {
  const key = fold(`${book.author}|${book.title}|cover`);
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return COVER_PALETTES[(hash >>> 0) % COVER_PALETTES.length] ?? COVER_PALETTES[0];
}
