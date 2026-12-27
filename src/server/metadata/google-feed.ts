import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { FetchLike } from "./provider.js";

export interface GoogleFeedEntry {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly description: string | null;
  readonly language: string | null;
  readonly isbns: readonly string[];
  readonly thumbnailUrl: string | null;
}

export interface GoogleFeedClientOptions {
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  readonly userAgent?: string;
  readonly baseUrl?: string;
  readonly maxBytes?: number;
}

export interface GoogleFeedClient {
  search(query: string): Promise<GoogleFeedEntry[]>;
}

const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_USER_AGENT = "Mediatech/0.2 (carnet de lecture personnel)";
const DEFAULT_BASE_URL = "https://books.google.com/books/feeds/volumes";
const MAX_FEED_BYTES = 1_000_000;
const THUMBNAIL_REL = "http://schemas.google.com/books/2008/thumbnail";
const GOOGLE_IMAGE_HOSTS = ["books.google.com", "books.google.fr", "books.googleusercontent.com"];

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: false,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (name) => name === "entry" || name === "link" || name === "dc:identifier" || name === "dc:creator",
});

type XmlObject = Record<string, unknown>;

function asObject(value: unknown): XmlObject | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as XmlObject) : null;
}

function asArray(value: unknown): readonly unknown[] {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null || value === "" ? [] : [value];
}

function textValue(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  const text = asObject(value)?.["#text"];
  return typeof text === "string" ? text : null;
}

function optionalText(value: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

function compactIsbn(value: string): string {
  return value.replace(/[-\s]/g, "").toUpperCase();
}

/** URL d'image Google Books normalisée en HTTPS, ou null si l'hôte n'est pas autorisé. */
export function normalizeGoogleImageUrl(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (
      !GOOGLE_IMAGE_HOSTS.includes(parsed.hostname) &&
      !parsed.hostname.endsWith(".googleusercontent.com")
    ) {
      return null;
    }
    parsed.protocol = "https:";
    return parsed.toString();
  } catch {
    return null;
  }
}

function thumbnailUrlFromLinks(value: unknown): string | null {
  for (const rawLink of asArray(value)) {
    const link = asObject(rawLink);
    if (!link || link["@_rel"] !== THUMBNAIL_REL) continue;
    const href = link["@_href"];
    if (typeof href !== "string") continue;
    const normalized = normalizeGoogleImageUrl(href);
    if (normalized !== null) return normalized;
  }
  return null;
}

function entryFromXml(value: unknown): GoogleFeedEntry | null {
  const entry = asObject(value);
  if (!entry) return null;
  const title = optionalText(textValue(entry["dc:title"]) ?? textValue(entry.title));
  const identifiers = asArray(entry["dc:identifier"])
    .map((identifier) => textValue(identifier))
    .filter((identifier): identifier is string => identifier !== null);
  const isbns = identifiers
    .filter((identifier) => /^ISBN:/i.test(identifier))
    .map((identifier) => compactIsbn(identifier.slice("ISBN:".length)))
    .filter((identifier) => identifier !== "");
  if (title === null && isbns.length === 0) return null;
  const authors = asArray(entry["dc:creator"])
    .map((creator) => textValue(creator))
    .filter((creator): creator is string => creator !== null && creator.trim() !== "");
  const id = textValue(entry.id)?.trim() ?? "";
  return {
    id,
    title: title ?? "",
    author: authors.map((author) => author.trim()).join(", "),
    description: optionalText(textValue(entry["dc:description"])),
    language: optionalText(textValue(entry["dc:language"])),
    isbns,
    thumbnailUrl: thumbnailUrlFromLinks(entry.link),
  };
}

/** Décode le flux Atom public de Google Books ; une réponse invalide lève une erreur. */
export function parseGoogleBooksFeed(xml: string): GoogleFeedEntry[] {
  let valid: boolean | object;
  try {
    valid = XMLValidator.validate(xml);
  } catch {
    throw new Error("Réponse Google Books invalide.");
  }
  if (valid !== true) throw new Error("Réponse Google Books invalide.");
  let parsed: unknown;
  try {
    parsed = xmlParser.parse(xml);
  } catch {
    throw new Error("Réponse Google Books invalide.");
  }
  const feed = asObject(asObject(parsed)?.feed);
  if (!feed) throw new Error("Réponse Google Books invalide.");
  return asArray(feed.entry).flatMap((entry) => {
    const parsedEntry = entryFromXml(entry);
    return parsedEntry === null ? [] : [parsedEntry];
  });
}

function sanitizeQueryTerm(value: string): string | null {
  const cleaned = value
    .replace(/["\\\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return cleaned === "" ? null : cleaned;
}

/**
 * Requêtes pour retrouver une autre édition du même ouvrage à partir de sa notice.
 * La requête précise est essayée d'abord, puis une requête plus large qui retrouve
 * les éditions où le prénom de l'auteur est abrégé en initiales.
 */
export function googleRelatedFeedQueries(entry: GoogleFeedEntry): string[] {
  const title = sanitizeQueryTerm(entry.title);
  if (title === null) return [];
  // `inauthor` attend un auteur par clause : les auteurs concaténés par « , »
  // ne retrouvent pas les autres éditions d'un ouvrage multi-auteurs.
  const author = sanitizeQueryTerm(entry.author.split(",")[0]?.trim() ?? "");
  const precise =
    author === null ? `intitle:"${title}"` : `intitle:"${title}" inauthor:"${author}"`;
  const broad = author === null ? title : `${title} ${author}`;
  return broad === precise ? [precise] : [precise, broad];
}

/** Première requête de repli pour retrouver une autre édition du même ouvrage. */
export function googleRelatedFeedQuery(entry: GoogleFeedEntry): string | null {
  return googleRelatedFeedQueries(entry)[0] ?? null;
}

function normalizedIsbn(value: string): string {
  return compactIsbn(value);
}

/** Retrouve l'entrée du flux correspondant exactement à l'ISBN demandé. */
export function findGoogleFeedEntryByIsbn(
  entries: readonly GoogleFeedEntry[],
  isbn: string,
): GoogleFeedEntry | null {
  const wanted = normalizedIsbn(isbn);
  return (
    entries.find((entry) =>
      entry.isbns.some((identifier) => normalizedIsbn(identifier) === wanted),
    ) ?? null
  );
}

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleMatches(exact: GoogleFeedEntry, candidate: GoogleFeedEntry): boolean {
  const left = fold(exact.title);
  const right = fold(candidate.title);
  if (left === "" || right === "") return false;
  return left === right || left.includes(right) || right.includes(left);
}

function authorNames(value: string): string[] {
  return value
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
}

function authorNameMatches(left: string, right: string): boolean {
  const leftFolded = fold(left);
  const rightFolded = fold(right);
  if (leftFolded === "" || rightFolded === "") return false;
  if (
    leftFolded === rightFolded ||
    leftFolded.includes(rightFolded) ||
    rightFolded.includes(leftFolded)
  ) {
    return true;
  }
  const leftTokens = leftFolded.split(" ").filter((token) => token !== "");
  const rightTokens = rightFolded.split(" ").filter((token) => token !== "");
  const leftSurname = leftTokens.at(-1);
  const rightSurname = rightTokens.at(-1);
  const leftFirst = leftTokens[0];
  const rightFirst = rightTokens[0];
  if (
    leftSurname === undefined ||
    rightSurname === undefined ||
    leftFirst === undefined ||
    rightFirst === undefined ||
    leftSurname !== rightSurname
  ) {
    return false;
  }
  if (leftFirst.length > 1 && rightFirst.length > 1) return leftFirst === rightFirst;
  return leftFirst.charAt(0) === rightFirst.charAt(0);
}

function authorMatches(exact: GoogleFeedEntry, candidate: GoogleFeedEntry): boolean {
  const left = fold(exact.author);
  if (left === "") return true;
  const right = fold(candidate.author);
  if (right === "") return false;
  if (left === right || left.includes(right) || right.includes(left)) return true;
  const leftNames = authorNames(exact.author);
  const rightNames = authorNames(candidate.author);
  if (leftNames.length === 0 || rightNames.length === 0) return false;
  const [shorter, longer] =
    leftNames.length <= rightNames.length ? [leftNames, rightNames] : [rightNames, leftNames];
  return shorter.every((name) => longer.some((other) => authorNameMatches(name, other)));
}

/** Choisit une autre édition portant une description ou une vignette, en préférant la langue. */
export function selectRelatedGoogleFeedEntry(
  entries: readonly GoogleFeedEntry[],
  exact: GoogleFeedEntry,
  field: "description" | "thumbnail",
): GoogleFeedEntry | null {
  const hasField = (entry: GoogleFeedEntry): boolean =>
    field === "description"
      ? (entry.description?.trim() ?? "") !== ""
      : entry.thumbnailUrl !== null;
  const candidates = entries.filter(
    (entry) =>
      entry.id !== exact.id && titleMatches(exact, entry) && authorMatches(exact, entry) && hasField(entry),
  );
  if (candidates.length === 0) return null;
  if (exact.language !== null) {
    const sameLanguage = candidates.find((entry) => entry.language === exact.language);
    if (sameLanguage) return sameLanguage;
  }
  return candidates[0] ?? null;
}

export function createGoogleFeedClient(options: GoogleFeedClientOptions = {}): GoogleFeedClient {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const maxBytes = options.maxBytes ?? MAX_FEED_BYTES;

  async function search(query: string): Promise<GoogleFeedEntry[]> {
    const url = new URL(baseUrl);
    url.searchParams.set("q", query);
    const response = await fetchImpl(url, {
      headers: { Accept: "application/atom+xml", "User-Agent": userAgent },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`Google Books a répondu ${response.status}.`);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > maxBytes) {
      throw new Error("Réponse Google Books invalide.");
    }
    return parseGoogleBooksFeed(new TextDecoder("utf-8").decode(buffer));
  }

  return { search };
}
