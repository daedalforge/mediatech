import { z } from "zod";
import type { BookMetadata } from "../../shared/api.js";
import { composeSeriesTitle, metadataTags } from "./format.js";
import { normalizedIsbnQuery } from "./isbn.js";
import { cleanOptionalText } from "./text.js";

export interface MetadataProvider {
  search(query: string): Promise<BookMetadata[]>;
}

export type FetchLike = typeof fetch;

export interface OpenLibraryProviderOptions {
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  readonly cacheTtlMs?: number;
  readonly now?: () => number;
  readonly userAgent?: string;
  readonly baseUrl?: string;
  readonly coversBaseUrl?: string;
  /** Complète un ISBN sans description avec celle d'une autre édition du même ouvrage. */
  readonly siblingDescriptions?: boolean;
}

const SEARCH_FIELDS = "key,title,author_name,isbn,cover_i,subject,description,series";
const SEARCH_LIMIT = 5;
const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_USER_AGENT = "Mediatech/0.2 (carnet de lecture personnel)";

const searchResponseSchema = z.object({
  docs: z.array(
    z.object({
      key: z.string().nullish(),
      title: z.string().nullish(),
      author_name: z.array(z.string()).nullish(),
      isbn: z.array(z.string()).nullish(),
      cover_i: z.number().int().positive().nullish(),
      subject: z.array(z.string()).nullish(),
      description: z.union([z.string(), z.object({ value: z.string() })]).nullish(),
      series: z.union([z.string(), z.array(z.string())]).nullish(),
    }),
  ),
});

const workSchema = z.object({
  description: z.union([z.string(), z.object({ value: z.string() })]).nullish(),
  subjects: z.array(z.string()).nullish(),
});

const editionSchema = z.object({
  description: z.union([z.string(), z.object({ value: z.string() })]).nullish(),
  series: z.union([z.string(), z.array(z.string())]).nullish(),
  languages: z.array(z.object({ key: z.string() })).nullish(),
});

const editionsSchema = z.object({
  entries: z.array(
    z.object({
      description: z.union([z.string(), z.object({ value: z.string() })]).nullish(),
      languages: z.array(z.object({ key: z.string() })).nullish(),
    }),
  ),
});

interface SearchDoc {
  readonly key?: string | null | undefined;
  readonly title?: string | null | undefined;
  readonly author_name?: string[] | null | undefined;
  readonly isbn?: string[] | null | undefined;
  readonly cover_i?: number | null | undefined;
  readonly subject?: string[] | null | undefined;
  readonly description?: string | { readonly value: string } | null | undefined;
  readonly series?: string | readonly string[] | null | undefined;
}

interface WorkDetails {
  readonly description: string | null;
  readonly subjects: readonly string[];
}

interface EditionDetails {
  readonly description: string | null;
  readonly series: readonly string[];
  readonly language: string | null;
}

interface SiblingEdition {
  readonly description: string;
  readonly language: string | null;
}

const EMPTY_EDITION: EditionDetails = { description: null, series: [], language: null };

function pickIsbn(isbns: readonly string[] | null | undefined): string | null {
  if (!isbns) return null;
  const values = isbns.map((isbn) => isbn.trim());
  return (
    values.find((isbn) => /^\d{13}$/.test(isbn)) ??
    values.find((isbn) => /^\d{9}[\dXx]$/.test(isbn))?.toUpperCase() ??
    null
  );
}

function workDetailsFromJson(value: unknown): WorkDetails {
  const parsed = workSchema.safeParse(value);
  if (!parsed.success) return { description: null, subjects: [] };
  return { description: descriptionFrom(parsed.data.description), subjects: parsed.data.subjects ?? [] };
}

function descriptionFrom(
  value: string | { readonly value: string } | null | undefined,
): string | null {
  if (typeof value === "string") return value;
  return value?.value ?? null;
}

function seriesFrom(value: string | readonly string[] | null | undefined): string[] {
  if (typeof value === "string") return [value];
  return value ? [...value] : [];
}

function editionDetailsFromJson(value: unknown): EditionDetails {
  const parsed = editionSchema.safeParse(value);
  if (!parsed.success) return EMPTY_EDITION;
  return {
    description: descriptionFrom(parsed.data.description),
    series: seriesFrom(parsed.data.series),
    language: languageFrom(parsed.data.languages),
  };
}

function languageFrom(
  languages: readonly { readonly key: string }[] | null | undefined,
): string | null {
  return languages?.[0]?.key ?? null;
}

function workKeyFor(doc: SearchDoc): string | null {
  const key = doc.key;
  return key && /^\/works\/[A-Za-z0-9]+$/.test(key) ? key : null;
}

function siblingEditionsFromJson(value: unknown): SiblingEdition[] {
  const parsed = editionsSchema.safeParse(value);
  if (!parsed.success) return [];
  return parsed.data.entries.flatMap((entry) => {
    const description = cleanOptionalText(descriptionFrom(entry.description), 700);
    if (!description) return [];
    return [{ description, language: languageFrom(entry.languages) }];
  });
}

function pickSiblingDescription(
  editions: readonly SiblingEdition[],
  preferredLanguage: string | null,
): string | null {
  if (preferredLanguage !== null) {
    const sameLanguage = editions.find((edition) => edition.language === preferredLanguage);
    if (sameLanguage) return sameLanguage.description;
  }
  return editions[0]?.description ?? null;
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error(`Open Library a répondu ${response.status}.`);
  return (await response.json()) as unknown;
}

export function createOpenLibraryMetadataProvider(
  options: OpenLibraryProviderOptions = {},
): MetadataProvider {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
  const baseUrl = (options.baseUrl ?? "https://openlibrary.org").replace(/\/$/, "");
  const coversBaseUrl = (options.coversBaseUrl ?? "https://covers.openlibrary.org").replace(/\/$/, "");
  const includeSiblingDescriptions = options.siblingDescriptions ?? true;
  const cache = new Map<string, { expiresAt: number; results: BookMetadata[] }>();
  const siblingCache = new Map<string, { expiresAt: number; editions: SiblingEdition[] }>();

  async function requestJson(url: URL | string): Promise<unknown> {
    const response = await fetchImpl(url, {
      headers: { Accept: "application/json", "User-Agent": userAgent },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return readJson(response);
  }

  async function detailsFor(doc: SearchDoc): Promise<WorkDetails> {
    const key = workKeyFor(doc);
    if (!key) {
      return { description: null, subjects: [] };
    }
    try {
      return workDetailsFromJson(await requestJson(new URL(key, baseUrl)));
    } catch {
      return { description: null, subjects: [] };
    }
  }

  async function editionFor(isbn: string): Promise<EditionDetails> {
    try {
      return editionDetailsFromJson(
        await requestJson(new URL(`/isbn/${encodeURIComponent(isbn)}.json`, baseUrl)),
      );
    } catch {
      return EMPTY_EDITION;
    }
  }

  async function siblingEditionsFor(workKey: string): Promise<SiblingEdition[]> {
    const cached = siblingCache.get(workKey);
    if (cached && cached.expiresAt > now()) return cached.editions;
    try {
      const url = new URL(`${workKey}/editions.json`, baseUrl);
      url.searchParams.set("limit", "50");
      const editions = siblingEditionsFromJson(await requestJson(url));
      siblingCache.set(workKey, { expiresAt: now() + cacheTtlMs, editions });
      return editions;
    } catch {
      return [];
    }
  }

  async function search(query: string): Promise<BookMetadata[]> {
    const trimmed = query.trim();
    const cacheKey = trimmed.toLowerCase();
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > now()) return cached.results;

    const url = new URL("/search.json", baseUrl);
    const isbnQuery = normalizedIsbnQuery(trimmed);
    if (isbnQuery) url.searchParams.set("isbn", isbnQuery);
    else url.searchParams.set("q", trimmed);
    url.searchParams.set("limit", String(SEARCH_LIMIT));
    url.searchParams.set("fields", SEARCH_FIELDS);

    const parsedSearch = searchResponseSchema.safeParse(await requestJson(url));
    if (!parsedSearch.success) throw new Error("Réponse Open Library invalide.");
    const docs = parsedSearch.data.docs as readonly SearchDoc[];
    const [workDetails, edition] = await Promise.all([
      Promise.all(docs.map(detailsFor)),
      isbnQuery ? editionFor(isbnQuery) : Promise.resolve(EMPTY_EDITION),
    ]);
    const baseDescriptions = docs.map((doc, index) =>
      cleanOptionalText(
        descriptionFrom(doc.description) ??
          workDetails[index]?.description ??
          (isbnQuery ? edition.description : null),
        700,
      ),
    );
    const siblingDescriptions: Array<SiblingEdition[] | null> = isbnQuery && includeSiblingDescriptions
      ? await Promise.all(
          docs.map(async (doc, index) => {
            if (baseDescriptions[index] !== null) return null;
            const key = workKeyFor(doc);
            return key === null ? null : siblingEditionsFor(key);
          }),
        )
      : docs.map(() => null);
    const descriptions = baseDescriptions.map((description, index) => {
      if (description !== null) return description;
      const siblings = siblingDescriptions[index];
      return siblings ? pickSiblingDescription(siblings, edition.language) : null;
    });

    const results = docs.flatMap((doc, index) => {
      const baseTitle = cleanOptionalText(doc.title, 120);
      if (!baseTitle) return [];
      const authors = (doc.author_name ?? []).join(", ");
      const author = cleanOptionalText(authors, 80) ?? "";
      const isbn = isbnQuery ?? pickIsbn(doc.isbn);
      const detailSubjects = workDetails[index]?.subjects;
      const rawSubjects = detailSubjects && detailSubjects.length > 0 ? detailSubjects : doc.subject ?? [];
      const series = [
        ...seriesFrom(doc.series),
        ...(isbnQuery ? edition.series : []),
      ];
      const title = isbnQuery
        ? (composeSeriesTitle(series, baseTitle) ?? baseTitle)
        : baseTitle;
      return [
        {
          title,
          author,
          isbn,
          description: descriptions[index] ?? null,
          tags: metadataTags({ series, collection: [], subjects: rawSubjects }),
          cover: doc.cover_i ? `${coversBaseUrl}/b/id/${doc.cover_i}-L.jpg` : null,
          source: "Open Library",
        },
      ];
    });

    cache.set(cacheKey, { expiresAt: now() + cacheTtlMs, results });
    return results;
  }

  return { search };
}
