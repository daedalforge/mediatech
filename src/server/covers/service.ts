import { ALLOWED_COVER_CONTENT_TYPES, MAX_COVER_BYTES } from "../../shared/covers.js";
import {
  createGoogleFeedClient,
  findGoogleFeedEntryByIsbn,
  googleRelatedFeedQuery,
  normalizeGoogleImageUrl,
  selectRelatedGoogleFeedEntry,
  type GoogleFeedClient,
} from "../metadata/google-feed.js";
import type { CoverCacheRecord, CoverCacheStore } from "./repository.js";

export type CoverFetch = typeof fetch;

export interface CoverServiceOptions {
  readonly fetch?: CoverFetch;
  readonly now?: () => Date;
  readonly timeoutMs?: number;
  readonly maxBytes?: number;
  readonly userAgent?: string;
  readonly openLibraryCoverBaseUrl?: string;
  readonly googleBooksApiBaseUrl?: string;
  readonly googleBooksViewApiBaseUrl?: string;
  readonly googleBooksFeedBaseUrl?: string;
  readonly googleBooksApiKey?: string;
  readonly bnfCoverBaseUrl?: string;
  readonly missingCacheTtlMs?: number;
}

export interface CoverImage {
  readonly data: Buffer;
  readonly contentType: string;
  readonly source: string;
}

export class CoverServiceError extends Error {
  constructor(message = "Le service de couvertures est indisponible.") {
    super(message);
    this.name = "CoverServiceError";
  }
}

const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_MAX_BYTES = MAX_COVER_BYTES;
const DEFAULT_USER_AGENT = "Mediatech/0.2 (carnet de lecture personnel)";
const DEFAULT_OPEN_LIBRARY_COVER_BASE_URL = "https://covers.openlibrary.org";
const DEFAULT_GOOGLE_BOOKS_API_BASE_URL = "https://www.googleapis.com/books/v1/volumes";
const DEFAULT_GOOGLE_BOOKS_VIEW_API_BASE_URL = "https://books.google.com/books";
const DEFAULT_GOOGLE_BOOKS_FEED_BASE_URL = "https://books.google.com/books/feeds/volumes";
const DEFAULT_BNF_COVER_BASE_URL =
  "https://openapi.bnf.fr/couverture/image/image/recupererImage";
const DEFAULT_MISSING_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const ALLOWED_IMAGE_TYPES = new Set<string>(ALLOWED_COVER_CONTENT_TYPES);

function googleCoverUrl(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("items" in value)) return null;
  const items = (value as { items?: unknown }).items;
  if (!Array.isArray(items)) return null;
  for (const item of items) {
    if (typeof item !== "object" || item === null || !("volumeInfo" in item)) continue;
    const volumeInfo = (item as { volumeInfo?: unknown }).volumeInfo;
    if (typeof volumeInfo !== "object" || volumeInfo === null || !("imageLinks" in volumeInfo)) {
      continue;
    }
    const imageLinks = (volumeInfo as { imageLinks?: unknown }).imageLinks;
    if (typeof imageLinks !== "object" || imageLinks === null) continue;
    const links = imageLinks as { thumbnail?: unknown; smallThumbnail?: unknown };
    const raw = typeof links.thumbnail === "string" ? links.thumbnail : links.smallThumbnail;
    if (typeof raw !== "string" || raw.trim() === "") continue;
    const normalized = normalizeGoogleImageUrl(raw);
    if (normalized !== null) return normalized;
  }
  return null;
}

function googleViewApiCoverUrl(text: string, isbn: string): string | null {
  const match = /^var\s+_GBSBookInfo\s*=\s*([\s\S]*)$/.exec(text.trim());
  if (!match?.[1]) throw new CoverServiceError();
  const json = match[1].trim().replace(/;$/, "").trim();
  let payload: unknown;
  try {
    payload = JSON.parse(json);
  } catch {
    throw new CoverServiceError();
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new CoverServiceError();
  }
  const info = (payload as Record<string, unknown>)[`ISBN:${isbn}`];
  if (typeof info !== "object" || info === null || Array.isArray(info)) return null;
  const raw = (info as { thumbnail_url?: unknown }).thumbnail_url;
  if (typeof raw !== "string" || raw.trim() === "") return null;
  return normalizeGoogleImageUrl(raw);
}

/** Résout et met en cache une couverture par ISBN, sans accepter d'URL fournie par l'utilisateur. */
export class CoverService {
  private readonly repository: CoverCacheStore;
  private readonly fetchImpl: CoverFetch;
  private readonly now: () => Date;
  private readonly timeoutMs: number;
  private readonly maxBytes: number;
  private readonly userAgent: string;
  private readonly openLibraryCoverBaseUrl: string;
  private readonly googleBooksApiBaseUrl: string;
  private readonly googleBooksViewApiBaseUrl: string;
  private readonly googleFeed: GoogleFeedClient;
  private readonly googleBooksApiKey: string;
  private readonly bnfCoverBaseUrl: string;
  private readonly missingCacheTtlMs: number;

  constructor(repository: CoverCacheStore, options: CoverServiceOptions = {}) {
    this.repository = repository;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.now = options.now ?? (() => new Date());
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.openLibraryCoverBaseUrl = (options.openLibraryCoverBaseUrl ?? DEFAULT_OPEN_LIBRARY_COVER_BASE_URL).replace(/\/$/, "");
    this.googleBooksApiBaseUrl = options.googleBooksApiBaseUrl ?? DEFAULT_GOOGLE_BOOKS_API_BASE_URL;
    this.googleBooksViewApiBaseUrl = options.googleBooksViewApiBaseUrl ?? DEFAULT_GOOGLE_BOOKS_VIEW_API_BASE_URL;
    this.googleFeed = createGoogleFeedClient({
      fetch: this.fetchImpl,
      timeoutMs: this.timeoutMs,
      userAgent: this.userAgent,
      baseUrl: options.googleBooksFeedBaseUrl ?? DEFAULT_GOOGLE_BOOKS_FEED_BASE_URL,
    });
    this.googleBooksApiKey = (options.googleBooksApiKey ?? "").trim();
    this.bnfCoverBaseUrl = options.bnfCoverBaseUrl ?? DEFAULT_BNF_COVER_BASE_URL;
    this.missingCacheTtlMs = options.missingCacheTtlMs ?? DEFAULT_MISSING_CACHE_TTL_MS;
  }

  async resolve(isbn: string): Promise<CoverImage | null> {
    const cached = this.repository.find(isbn);
    if (cached?.status === "found" && cached.data !== null && cached.contentType !== null) {
      return { data: cached.data, contentType: cached.contentType, source: cached.source ?? "cache" };
    }
    if (cached?.status === "missing" && this.missingCacheIsFresh(cached)) return null;

    let answered = false;
    const providers = [
      () => this.bnfCover(isbn),
      () => this.openLibrary(isbn),
      () => this.googleBooks(isbn),
    ];
    for (const provider of providers) {
      try {
        const image = await provider();
        answered = true;
        if (image) {
          this.repository.save({
            isbn,
            status: "found",
            contentType: image.contentType,
            data: image.data,
            source: image.source,
            fetchedAt: this.now().toISOString(),
          });
          return image;
        }
      } catch {
        // Une source indisponible ne bloque pas les suivantes.
      }
    }
    if (!answered) throw new CoverServiceError();
    this.repository.save({
      isbn,
      status: "missing",
      contentType: null,
      data: null,
      source: null,
      fetchedAt: this.now().toISOString(),
    });
    return null;
  }

  /** Provenance et date de récupération d'une couverture mise en cache. */
  metadata(isbn: string): { readonly source: string; readonly fetchedAt: string } | null {
    const cached = this.repository.find(isbn);
    if (cached?.status !== "found" || cached.source === null) return null;
    return { source: cached.source, fetchedAt: cached.fetchedAt };
  }

  private missingCacheIsFresh(record: CoverCacheRecord): boolean {
    const fetchedAt = Date.parse(record.fetchedAt);
    if (Number.isNaN(fetchedAt)) return false;
    return this.now().getTime() - fetchedAt < this.missingCacheTtlMs;
  }

  private async fetchWithTimeout(url: URL | string, accept: string): Promise<Response> {
    return this.fetchImpl(url, {
      headers: { Accept: accept, "User-Agent": this.userAgent },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  }

  private async imageFromResponse(response: Response, source: string): Promise<CoverImage | null> {
    if (response.status === 404) return null;
    if (!response.ok) throw new CoverServiceError();
    const header = response.headers.get("content-type");
    const contentType = header?.split(";")[0]?.trim().toLowerCase();
    if (!contentType || !ALLOWED_IMAGE_TYPES.has(contentType)) return null;
    const declaredLength = Number(response.headers.get("content-length") ?? "");
    if (Number.isFinite(declaredLength) && declaredLength > this.maxBytes) return null;
    const data = Buffer.from(await response.arrayBuffer());
    if (data.byteLength === 0 || data.byteLength > this.maxBytes) return null;
    return { data, contentType, source };
  }

  private async openLibrary(isbn: string): Promise<CoverImage | null> {
    const response = await this.fetchWithTimeout(
      `${this.openLibraryCoverBaseUrl}/b/isbn/${isbn}-L.jpg?default=false`,
      "image/*",
    );
    return this.imageFromResponse(response, "openlibrary");
  }

  private async googleBooks(isbn: string): Promise<CoverImage | null> {
    let officialError: unknown = null;
    let viewError: unknown = null;
    let feedError: unknown = null;
    let definitiveMissing = false;
    if (this.googleBooksApiKey !== "") {
      try {
        const image = await this.googleBooksApi(isbn);
        if (image) return image;
        definitiveMissing = true;
      } catch (error) {
        officialError = error;
      }
    }
    try {
      const image = await this.googleBooksViewApi(isbn);
      if (image) return image;
      definitiveMissing = true;
    } catch (error) {
      viewError = error;
    }
    try {
      const image = await this.googleBooksFeed(isbn);
      if (image) return image;
      definitiveMissing = true;
    } catch (error) {
      feedError = error;
    }
    if (!definitiveMissing) {
      throw officialError ?? viewError ?? feedError ?? new CoverServiceError();
    }
    return null;
  }

  private async imageFromGoogleThumbnail(url: string | null): Promise<CoverImage | null> {
    if (url === null) return null;
    const response = await this.fetchWithTimeout(url, "image/*");
    return this.imageFromResponse(response, "google-books");
  }

  /**
   * Flux Atom public de Google Books : vignette de l'édition exacte, sinon celle d'une
   * autre édition du même ouvrage (par exemple un ISBN numérique voisin).
   */
  private async googleBooksFeed(isbn: string): Promise<CoverImage | null> {
    const entries = await this.googleFeed.search(`isbn:${isbn}`);
    const exact = findGoogleFeedEntryByIsbn(entries, isbn) ?? entries[0] ?? null;
    if (!exact) return null;
    if (exact.thumbnailUrl !== null) {
      try {
        const image = await this.imageFromGoogleThumbnail(exact.thumbnailUrl);
        if (image) return image;
      } catch {
        // Une vignette exacte indisponible ne bloque pas la recherche d'une autre édition.
      }
    }
    const query = googleRelatedFeedQuery(exact);
    if (query === null) return null;
    const relatedEntries = await this.googleFeed.search(query);
    const related = selectRelatedGoogleFeedEntry(relatedEntries, exact, "thumbnail");
    return this.imageFromGoogleThumbnail(related?.thumbnailUrl ?? null);
  }

  private async googleBooksApi(isbn: string): Promise<CoverImage | null> {
    const api = new URL(this.googleBooksApiBaseUrl);
    api.searchParams.set("q", `isbn:${isbn}`);
    api.searchParams.set("key", this.googleBooksApiKey);
    const response = await this.fetchWithTimeout(api.toString(), "application/json");
    if (response.status === 404) return null;
    if (!response.ok) throw new CoverServiceError();
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new CoverServiceError();
    }
    const imageUrl = googleCoverUrl(payload);
    if (!imageUrl) return null;
    const imageResponse = await this.fetchWithTimeout(imageUrl, "image/*");
    return this.imageFromResponse(imageResponse, "google-books");
  }

  private async bnfCover(isbn: string): Promise<CoverImage | null> {
    const api = new URL(this.bnfCoverBaseUrl);
    api.searchParams.set("ISBN", isbn);
    api.searchParams.set("couverture", "1");
    api.searchParams.set("taille", "originale");
    api.searchParams.set("largeur", "500");
    api.searchParams.set("hauteur", "750");
    const response = await this.fetchWithTimeout(api.toString(), "image/*");
    // L'API BnF répond 500 lorsque la notice ne contient pas d'image de couverture.
    if (response.status === 404 || response.status === 500) return null;
    if (!response.ok) throw new CoverServiceError();
    return this.imageFromResponse(response, "bnf");
  }

  private async googleBooksViewApi(isbn: string): Promise<CoverImage | null> {
    const api = new URL(this.googleBooksViewApiBaseUrl);
    api.searchParams.set("jscmd", "viewapi");
    api.searchParams.set("bibkeys", `ISBN:${isbn}`);
    const response = await this.fetchWithTimeout(
      api.toString(),
      "application/javascript, application/json;q=0.9, */*;q=0.8",
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new CoverServiceError();
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new CoverServiceError();
    }
    const imageUrl = googleViewApiCoverUrl(text, isbn);
    if (!imageUrl) return null;
    const imageResponse = await this.fetchWithTimeout(imageUrl, "image/*");
    return this.imageFromResponse(imageResponse, "google-books");
  }
}
