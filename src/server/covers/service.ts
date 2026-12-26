import { ALLOWED_COVER_CONTENT_TYPES, MAX_COVER_BYTES } from "../../shared/covers.js";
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
const DEFAULT_MISSING_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const ALLOWED_IMAGE_TYPES = new Set<string>(ALLOWED_COVER_CONTENT_TYPES);
const GOOGLE_IMAGE_HOSTS = ["books.google.com", "books.googleusercontent.com"];

function isGoogleImageHost(hostname: string): boolean {
  return GOOGLE_IMAGE_HOSTS.includes(hostname) || hostname.endsWith(".googleusercontent.com");
}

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
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      if (!isGoogleImageHost(parsed.hostname)) continue;
      parsed.protocol = "https:";
      return parsed.toString();
    } catch {
      continue;
    }
  }
  return null;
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
    this.missingCacheTtlMs = options.missingCacheTtlMs ?? DEFAULT_MISSING_CACHE_TTL_MS;
  }

  async resolve(isbn: string): Promise<CoverImage | null> {
    const cached = this.repository.find(isbn);
    if (cached?.status === "found" && cached.data !== null && cached.contentType !== null) {
      return { data: cached.data, contentType: cached.contentType, source: cached.source ?? "cache" };
    }
    if (cached?.status === "missing" && this.missingCacheIsFresh(cached)) return null;

    const errors: unknown[] = [];
    const providers = [() => this.openLibrary(isbn), () => this.googleBooks(isbn)];
    for (const provider of providers) {
      try {
        const image = await provider();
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
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) throw new CoverServiceError();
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
    const api = new URL(this.googleBooksApiBaseUrl);
    api.searchParams.set("q", `isbn:${isbn}`);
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
}
