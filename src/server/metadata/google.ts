import { z } from "zod";
import type { BookMetadata } from "../../shared/api.js";
import {
  createGoogleFeedClient,
  findGoogleFeedEntryByIsbn,
  googleRelatedFeedQueries,
  selectRelatedGoogleFeedEntry,
} from "./google-feed.js";
import { normalizedIsbnQuery } from "./isbn.js";
import type { FetchLike, MetadataProvider } from "./provider.js";
import { cleanOptionalText } from "./text.js";

export interface GoogleBooksMetadataProviderOptions {
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  readonly cacheTtlMs?: number;
  readonly now?: () => number;
  readonly userAgent?: string;
  readonly apiBaseUrl?: string;
  readonly viewApiBaseUrl?: string;
  readonly feedBaseUrl?: string;
  readonly apiKey?: string;
}

const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_USER_AGENT = "Mediatech/0.2 (carnet de lecture personnel)";
const DEFAULT_API_BASE_URL = "https://www.googleapis.com/books/v1/volumes";
const DEFAULT_VIEW_API_BASE_URL = "https://books.google.com/books";
const MAX_PAGE_BYTES = 1_000_000;
const GOOGLE_BOOKS_PAGE_HOSTS = new Set(["books.google.com", "books.google.fr"]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  ccedil: "ç",
  ecirc: "ê",
  acirc: "â",
  icirc: "î",
  ocirc: "ô",
  ucirc: "û",
  ugrave: "ù",
  euml: "ë",
  iuml: "ï",
  uuml: "ü",
  oelig: "œ",
  aelig: "æ",
  laquo: "«",
  raquo: "»",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

const volumeInfoSchema = z.object({
  title: z.string().nullish(),
  authors: z.array(z.string()).nullish(),
  description: z.string().nullish(),
});

const volumesSchema = z.object({
  items: z.array(z.object({ volumeInfo: volumeInfoSchema.nullish() }).nullish()).nullish(),
});

interface GoogleBookData {
  readonly title: string | null;
  readonly author: string;
  readonly description: string | null;
}

interface HtmlMeta {
  readonly title: string | null;
  readonly description: string | null;
}

function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, (match, code: string) => {
    const lower = code.toLowerCase();
    if (lower.startsWith("#x")) {
      const parsed = Number.parseInt(lower.slice(2), 16);
      return parsed >= 0 && parsed <= 0x10ffff ? String.fromCodePoint(parsed) : match;
    }
    if (lower.startsWith("#")) {
      const parsed = Number.parseInt(lower.slice(1), 10);
      return parsed >= 0 && parsed <= 0x10ffff ? String.fromCodePoint(parsed) : match;
    }
    return NAMED_ENTITIES[lower] ?? match;
  });
}

function cleanGoogleText(value: string | null | undefined, maxLength: number): string | null {
  if (!value) return null;
  return cleanOptionalText(decodeHtmlEntities(value.replace(/<[^>]*>/g, " ")), maxLength);
}

function googleBookDataFromJson(value: unknown): GoogleBookData | null {
  const parsed = volumesSchema.safeParse(value);
  if (!parsed.success) return null;
  let titleOnly: GoogleBookData | null = null;
  for (const item of parsed.data.items ?? []) {
    const info = item?.volumeInfo;
    if (!info) continue;
    const title = cleanGoogleText(info.title, 120);
    const author = cleanOptionalText((info.authors ?? []).join(", "), 80) ?? "";
    const description = cleanGoogleText(info.description, 700);
    if (description !== null) return { title, author, description };
    if (titleOnly === null && title !== null) titleOnly = { title, author, description: null };
  }
  return titleOnly;
}

function viewApiInfoUrl(text: string, isbn: string): string | null {
  const match = /^var\s+_GBSBookInfo\s*=\s*([\s\S]*)$/.exec(text.trim());
  if (!match?.[1]) throw new Error("Réponse Google Books invalide.");
  const json = match[1].trim().replace(/;$/, "").trim();
  let payload: unknown;
  try {
    payload = JSON.parse(json);
  } catch {
    throw new Error("Réponse Google Books invalide.");
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error("Réponse Google Books invalide.");
  }
  const info = (payload as Record<string, unknown>)[`ISBN:${isbn}`];
  if (typeof info !== "object" || info === null || Array.isArray(info)) return null;
  const raw = (info as { info_url?: unknown }).info_url;
  return typeof raw === "string" && raw.trim() !== "" ? raw : null;
}

function decodeHtml(buffer: ArrayBuffer, contentType: string): string {
  const headerCharset = /charset\s*=\s*"?([^";\s]+)/i.exec(contentType)?.[1];
  let charset = headerCharset;
  if (!charset) {
    const head = new TextDecoder("windows-1252").decode(buffer.slice(0, 1024));
    charset = /<meta[^>]+charset\s*=\s*["']?([^"'\s>]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(charset ?? "utf-8").decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

function htmlMeta(html: string): HtmlMeta {
  let title: string | null = null;
  let description: string | null = null;
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attributes: Record<string, string> = {};
    for (const match of tag.matchAll(
      /([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g,
    )) {
      const key = match[1];
      if (key === undefined) continue;
      attributes[key.toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
    }
    const name = (attributes.name ?? "").toLowerCase();
    const property = (attributes.property ?? "").toLowerCase();
    const content = attributes.content ?? "";
    if (title === null && (name === "title" || property === "og:title")) title = content;
    if (description === null && (name === "description" || property === "og:description")) {
      description = content;
    }
  }
  if (title === null) {
    const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    if (match?.[1]) {
      title = match[1].replace(/\s+-\s+Google\s+(?:Livres|Books)\s*$/i, "").trim();
    }
  }
  return { title, description };
}

export function createGoogleBooksMetadataProvider(
  options: GoogleBooksMetadataProviderOptions = {},
): MetadataProvider {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
  const apiBaseUrl = options.apiBaseUrl ?? DEFAULT_API_BASE_URL;
  const viewApiBaseUrl = options.viewApiBaseUrl ?? DEFAULT_VIEW_API_BASE_URL;
  const apiKey = (options.apiKey ?? "").trim();
  const cache = new Map<string, { expiresAt: number; results: BookMetadata[] }>();
  const feed = createGoogleFeedClient({
    fetch: fetchImpl,
    timeoutMs,
    userAgent,
    ...(options.feedBaseUrl ? { baseUrl: options.feedBaseUrl } : {}),
  });

  async function fetchOfficial(isbn: string): Promise<GoogleBookData | null> {
    const api = new URL(apiBaseUrl);
    api.searchParams.set("q", `isbn:${isbn}`);
    api.searchParams.set("key", apiKey);
    const response = await fetchImpl(api, {
      headers: { Accept: "application/json", "User-Agent": userAgent },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Google Books a répondu ${response.status}.`);
    let payload: unknown;
    try {
      payload = (await response.json()) as unknown;
    } catch {
      throw new Error("Réponse Google Books invalide.");
    }
    return googleBookDataFromJson(payload);
  }

  async function fetchPage(infoUrl: string): Promise<GoogleBookData | null> {
    let url: URL;
    try {
      url = new URL(infoUrl);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" || !GOOGLE_BOOKS_PAGE_HOSTS.has(url.hostname)) return null;

    const response = await fetchImpl(url, {
      headers: { Accept: "text/html", "User-Agent": userAgent },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Google Books a répondu ${response.status}.`);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_PAGE_BYTES) return null;
    const html = decodeHtml(buffer, response.headers.get("content-type") ?? "");
    const meta = htmlMeta(html);
    const title = cleanGoogleText(meta.title, 120);
    const description = cleanGoogleText(meta.description, 700);
    if (title === null && description === null) return null;
    return { title, author: "", description };
  }

  async function fetchViewApi(isbn: string): Promise<GoogleBookData | null> {
    const api = new URL(viewApiBaseUrl);
    api.searchParams.set("jscmd", "viewapi");
    api.searchParams.set("bibkeys", `ISBN:${isbn}`);
    const response = await fetchImpl(api, {
      headers: {
        Accept: "application/javascript, application/json;q=0.9, */*;q=0.8",
        "User-Agent": userAgent,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Google Books a répondu ${response.status}.`);
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new Error("Réponse Google Books invalide.");
    }
    const infoUrl = viewApiInfoUrl(text, isbn);
    if (infoUrl === null) return null;
    return fetchPage(infoUrl);
  }

  /**
   * Flux Atom public de Google Books : la notice exacte de l'ISBN, puis une autre
   * édition du même ouvrage quand elle seule porte une description.
   */
  async function fetchFeedData(isbn: string): Promise<GoogleBookData | null> {
    const entries = await feed.search(`isbn:${isbn}`);
    const exact = findGoogleFeedEntryByIsbn(entries, isbn) ?? entries[0] ?? null;
    if (!exact) return null;
    const title = cleanGoogleText(exact.title, 120);
    const author = cleanOptionalText(exact.author, 80) ?? "";
    let description = cleanGoogleText(exact.description, 700);
    if (description === null) {
      for (const query of googleRelatedFeedQueries(exact)) {
        try {
          const relatedEntries = await feed.search(query);
          const related = selectRelatedGoogleFeedEntry(relatedEntries, exact, "description");
          const relatedDescription = cleanGoogleText(related?.description, 700);
          if (relatedDescription !== null) {
            description = relatedDescription;
            break;
          }
        } catch {
          // La description d'une autre édition est un complément : son échec ne bloque pas.
        }
      }
    }
    if (title === null && description === null) return null;
    return { title, author, description };
  }

  async function fetchGoogleBookData(isbn: string): Promise<GoogleBookData | null> {
    let official: GoogleBookData | null = null;
    let officialError: unknown = null;
    let officialAnswered = false;
    if (apiKey !== "") {
      try {
        official = await fetchOfficial(isbn);
        officialAnswered = true;
      } catch (error) {
        officialError = error;
      }
      if (official?.description !== null && official?.description !== undefined) return official;
    }

    let view: GoogleBookData | null = null;
    let viewError: unknown = null;
    let viewAnswered = false;
    try {
      view = await fetchViewApi(isbn);
      viewAnswered = true;
    } catch (error) {
      viewError = error;
    }

    let feedData: GoogleBookData | null = null;
    let feedError: unknown = null;
    let feedAnswered = false;
    if (view?.description === null || view?.description === undefined) {
      try {
        feedData = await fetchFeedData(isbn);
        feedAnswered = true;
      } catch (error) {
        feedError = error;
      }
    }

    const title = official?.title ?? feedData?.title ?? view?.title ?? null;
    const author =
      [official?.author, feedData?.author, view?.author].find(
        (value) => value !== undefined && value.trim() !== "",
      ) ?? "";
    const description = official?.description ?? view?.description ?? feedData?.description ?? null;
    if (title !== null || description !== null) {
      return { title, author, description };
    }

    if (!officialAnswered && !viewAnswered && !feedAnswered) {
      throw officialError ?? viewError ?? feedError ?? new Error("Google Books indisponible.");
    }
    return null;
  }

  async function search(query: string): Promise<BookMetadata[]> {
    const isbn = normalizedIsbnQuery(query.trim());
    if (!isbn) return [];
    const cached = cache.get(isbn);
    if (cached && cached.expiresAt > now()) return cached.results;

    const data = await fetchGoogleBookData(isbn);
    const results: BookMetadata[] =
      data === null
        ? []
        : [
            {
              title: data.title ?? "",
              author: data.author,
              isbn,
              description: data.description,
              tags: [],
              cover: null,
              source: "Google Books",
            },
          ];
    cache.set(isbn, { expiresAt: now() + cacheTtlMs, results });
    return results;
  }

  return { search };
}
