import { XMLParser, XMLValidator } from "fast-xml-parser";
import { isbn10FromIsbn13, isbn13FromIsbn10, normalizeIsbn } from "../../domain/isbn.js";
import type { BookMetadata } from "../../shared/api.js";
import { composeSeriesTitle, metadataTags } from "./format.js";
import { normalizedIsbnQuery } from "./isbn.js";
import type { FetchLike, MetadataProvider } from "./provider.js";
import { cleanOptionalText } from "./text.js";

export interface BnFMetadataProviderOptions {
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  /** Délai des recherches texte, qui interrogent deux index et récupèrent plus de notices. */
  readonly textTimeoutMs?: number;
  readonly cacheTtlMs?: number;
  readonly now?: () => number;
  readonly userAgent?: string;
  readonly baseUrl?: string;
}

const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_TEXT_TIMEOUT_MS = 10_000;
const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_USER_AGENT = "Mediatech/0.2 (carnet de lecture personnel)";
const DEFAULT_BASE_URL = "https://catalogue.bnf.fr";
const SEARCH_LIMIT = 5;
const TEXT_SEARCH_CANDIDATE_LIMIT = 20;
const RELATED_SEARCH_LIMIT = 50;

const PERSON_TAGS = new Set(["700", "701", "702"]);
const SUBJECT_TAGS = new Set(["608", "606"]);
const INCLUDED_ROLES = new Set(["070", "440"]);

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (name) => name === "record" || name === "datafield" || name === "subfield",
});

type XmlObject = Record<string, unknown>;

interface BnfSubfield {
  readonly code: string;
  readonly value: string;
}

interface BnfField {
  readonly tag: string;
  readonly subfields: readonly BnfSubfield[];
}

interface ParsedBnfRecord {
  readonly metadata: BookMetadata;
  readonly mainTitle: string;
  readonly subtitle: string;
  readonly volume: string | null;
  readonly series: string | null;
  readonly seriesVolume: string | null;
  readonly language: string | null;
  readonly authorSurname: string | null;
}

interface ParsedBnfResponse {
  readonly records: ParsedBnfRecord[];
  readonly count: number;
}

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

function parseField(raw: unknown): BnfField | null {
  const field = asObject(raw);
  const tag = field?.["@_tag"];
  if (!field || typeof tag !== "string") return null;
  const subfields = asArray(field.subfield).flatMap((rawSubfield) => {
    const subfield = asObject(rawSubfield);
    const code = subfield?.["@_code"];
    const value = textValue(subfield);
    if (typeof code !== "string" || value === null) return [];
    return [{ code, value }];
  });
  return { tag, subfields };
}

function fieldValue(field: BnfField | undefined, code: string): string | null {
  return field?.subfields.find((subfield) => subfield.code === code)?.value ?? null;
}

function isbnFromFields(fields: readonly BnfField[]): string | null {
  const raw = fieldValue(fields.find((field) => field.tag === "010"), "a");
  return raw === null ? null : normalizeIsbn(raw);
}

type BnfTextOrigin = "title" | "author";

const TEXT_CONNECTORS = new Set([
  "le",
  "la",
  "les",
  "l",
  "un",
  "une",
  "des",
  "du",
  "de",
  "d",
  "au",
  "aux",
]);

function comparableKey(value: string): string {
  return normalizedKey(value)
    .split(" ")
    .filter((token) => token !== "" && !TEXT_CONNECTORS.has(token))
    .join(" ");
}

function textRelevance(
  metadata: BookMetadata,
  normalizedQuery: string,
  origin: BnfTextOrigin,
): number {
  const queryKey = comparableKey(normalizedQuery);
  const queryTokens = queryKey.split(" ").filter(Boolean);
  const title = comparableKey(metadata.title);
  const author = comparableKey(metadata.author);
  const target = origin === "title" ? title : author;
  const other = origin === "title" ? author : title;
  const targetTokens = target.split(" ").filter(Boolean);
  const matches = queryTokens.filter((token) => targetTokens.includes(token)).length;
  const coverage = queryTokens.length === 0 ? 0 : matches / queryTokens.length;
  let score = 0;
  if (target === queryKey) score += 100;
  if (queryKey !== "" && target.includes(queryKey)) score += 40;
  score += Math.round(coverage * 30);
  if (queryKey !== "" && other.includes(queryKey)) score += 5;
  if (metadata.isbn !== null) score += 8;
  if (hasText(metadata.description)) score += 2;
  return score;
}

function personName(field: BnfField): string | null {
  const family = fieldValue(field, "a");
  const given = fieldValue(field, "b");
  const parts = [given, family].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" ") : null;
}

function collectionTitle(fields: readonly BnfField[]): string | null {
  const value =
    fieldValue(fields.find((field) => field.tag === "225"), "a") ??
    fieldValue(fields.find((field) => field.tag === "410"), "t");
  return cleanOptionalText(value, 80);
}

function seriesTitle(fields: readonly BnfField[]): string | null {
  return cleanOptionalText(fieldValue(fields.find((field) => field.tag === "461"), "t"), 80);
}

function fold(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function hasText(value: string | null): boolean {
  return (value?.trim() ?? "") !== "";
}

/** L'ISBN fourni puis son équivalent 10/13 : certaines notices anciennes ne sont indexées que sous une forme. */
function isbnVariants(isbn: string): readonly string[] {
  const alternate =
    isbn.length === 13 ? isbn10FromIsbn13(isbn) : isbn13FromIsbn10(isbn);
  return alternate === null || alternate === isbn ? [isbn] : [isbn, alternate];
}

function normalizedKey(value: string): string {
  return fold(value).replace(/[^a-z0-9]+/g, " ").trim();
}

function volumeKey(value: string | null): string {
  if (value === null) return "";
  const digits = /[0-9]+/.exec(value);
  if (digits) return String(Number.parseInt(digits[0], 10));
  return normalizedKey(value);
}

function sanitizeQueryTerm(value: string): string | null {
  const cleaned = value
    .replace(/["\\\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return cleaned === "" ? null : cleaned;
}

function titleQuery(
  title: string,
  volume: string | null,
  authorSurname: string | null,
): string | null {
  const titleTerm = sanitizeQueryTerm(title);
  if (titleTerm === null) return null;
  const parts = [`bib.title all "${titleTerm}"`];
  if (volume !== null) {
    const volumeTerm = sanitizeQueryTerm(volume);
    if (volumeTerm !== null) parts.push(`bib.title all "${volumeTerm}"`);
  }
  if (authorSurname !== null) {
    const authorTerm = sanitizeQueryTerm(authorSurname);
    if (authorTerm !== null) parts.push(`bib.author all "${authorTerm}"`);
  }
  return parts.join(" and ");
}

/** Requête pour retrouver une autre édition du même ouvrage quand la notice n'a pas de résumé. */
function relatedQuery(record: ParsedBnfRecord): string | null {
  if (record.series === null || record.seriesVolume === null) return null;
  return titleQuery(record.series, record.seriesVolume, record.authorSurname);
}

function isRelatedEdition(original: ParsedBnfRecord, candidate: ParsedBnfRecord): boolean {
  if (!hasText(candidate.metadata.description)) return false;
  if (original.series === null || original.seriesVolume === null) return false;
  if (normalizedKey(candidate.mainTitle) !== normalizedKey(original.mainTitle)) return false;
  if (normalizedKey(candidate.subtitle) !== normalizedKey(original.subtitle)) return false;
  if (
    original.language !== null &&
    candidate.language !== null &&
    original.language !== candidate.language
  ) {
    return false;
  }
  if (original.authorSurname !== null) {
    if (candidate.authorSurname === null) return false;
    if (normalizedKey(candidate.authorSurname) !== normalizedKey(original.authorSurname)) return false;
  }
  if (candidate.series === null) return false;
  if (normalizedKey(candidate.series) !== normalizedKey(original.series)) return false;
  return volumeKey(candidate.seriesVolume) === volumeKey(original.seriesVolume);
}

/** Déduit un tag de type de livre à partir des genres et sujets BnF. */
export function inferTypeTagFromSubjects(subjects: readonly string[]): string | null {
  const text = subjects.map(fold).join(" ");
  if (/\bmangas?\b/.test(text)) return "manga";
  if (/\bbandes? dessin/.test(text)) return "bd";
  if (/\bromans?\b/.test(text)) return "roman";
  if (/\bessais?\b/.test(text)) return "essai";
  return null;
}

function parseMarcRecord(marc: XmlObject, requestedIsbn: string | null): ParsedBnfRecord | null {
  const fields = asArray(marc.datafield)
    .map(parseField)
    .filter((field): field is BnfField => field !== null);

  const titleField = fields.find((field) => field.tag === "200");
  const mainTitle = fieldValue(titleField, "a");
  if (!titleField || !mainTitle) return null;

  const subtitle = fieldValue(titleField, "e");
  const volume = fieldValue(titleField, "h");
  let rawTitle = mainTitle;
  if (subtitle) rawTitle += ` : ${subtitle}`;
  if (volume) rawTitle += `. ${volume}`;
  const baseTitle = cleanOptionalText(rawTitle, 120);
  if (!baseTitle) return null;

  const people = fields
    .filter((field) => PERSON_TAGS.has(field.tag))
    .flatMap((field) => {
      const name = personName(field);
      if (!name) return [];
      return [
        {
          name,
          family: fieldValue(field, "a") ?? "",
          role: fieldValue(field, "4") ?? "",
        },
      ];
    });
  const eligiblePeople = people.filter((person) => person.role === "" || INCLUDED_ROLES.has(person.role));
  const selectedPeople = eligiblePeople.length > 0 ? eligiblePeople : people;
  const authorNames = Array.from(new Set(selectedPeople.map((person) => person.name)));
  const author = cleanOptionalText(authorNames.join(", "), 80) ?? "";
  const authorSurname =
    selectedPeople.find((person) => person.family.trim() !== "")?.family ?? null;

  const summary = cleanOptionalText(fieldValue(fields.find((field) => field.tag === "330"), "a"), 700);
  const subjects = fields
    .filter((field) => SUBJECT_TAGS.has(field.tag))
    .flatMap((field) => field.subfields.filter((subfield) => subfield.code === "a").map((subfield) => subfield.value));
  const typeTag = inferTypeTagFromSubjects(subjects);
  const collection = collectionTitle(fields);
  const series = seriesTitle(fields);
  const seriesVolume = cleanOptionalText(
    fieldValue(fields.find((field) => field.tag === "461"), "v"),
    20,
  );
  const language = cleanOptionalText(
    fieldValue(fields.find((field) => field.tag === "101"), "a"),
    10,
  );
  const tags = metadataTags({
    type: typeTag,
    series: series === null ? [] : [series],
    collection: collection === null ? [] : [collection],
    subjects,
  });
  const title = composeSeriesTitle(series === null ? [] : [series], baseTitle) ?? baseTitle;

  return {
    metadata: {
      title,
      author,
      isbn: requestedIsbn ?? isbnFromFields(fields),
      description: summary,
      tags,
      cover: null,
    },
    mainTitle,
    subtitle: subtitle ?? "",
    volume,
    series,
    seriesVolume,
    language,
    authorSurname,
  };
}

function parseResponse(xml: string, requestedIsbn: string | null): ParsedBnfResponse {
  let valid: boolean | object;
  try {
    valid = XMLValidator.validate(xml);
  } catch {
    throw new Error("Réponse BnF invalide.");
  }
  if (valid !== true) throw new Error("Réponse BnF invalide.");

  let parsed: unknown;
  try {
    parsed = xmlParser.parse(xml);
  } catch {
    throw new Error("Réponse BnF invalide.");
  }

  const response = asObject(asObject(parsed)?.searchRetrieveResponse);
  if (!response) throw new Error("Réponse BnF invalide.");
  if (response.diagnostics !== undefined && response.diagnostics !== "") {
    throw new Error("La BnF a renvoyé une erreur.");
  }
  const count = textValue(response.numberOfRecords);
  if (count === null) throw new Error("Réponse BnF invalide.");
  if (count === "0") return { records: [], count: 0 };

  const records = asObject(response.records);
  if (!records) throw new Error("Réponse BnF invalide.");

  return {
    count: Number.parseInt(count, 10),
    records: asArray(records.record)
      .flatMap((wrapper) => {
        const recordData = asObject(asObject(wrapper)?.recordData);
        const marc = asObject(asArray(recordData?.record)[0]);
        return marc ? [marc] : [];
      })
      .flatMap((marc) => {
        const result = parseMarcRecord(marc, requestedIsbn);
        return result ? [result] : [];
      }),
  };
}

export function createBnFMetadataProvider(options: BnFMetadataProviderOptions = {}): MetadataProvider {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const textTimeoutMs = options.textTimeoutMs ?? DEFAULT_TEXT_TIMEOUT_MS;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
  const cache = new Map<string, { expiresAt: number; results: BookMetadata[] }>();

  async function fetchResponse(
    queryValue: string,
    maximumRecords: number,
    requestedIsbn: string | null,
    requestTimeoutMs = timeoutMs,
  ): Promise<ParsedBnfResponse> {
    const url = new URL("/api/SRU", baseUrl);
    url.searchParams.set("version", "1.2");
    url.searchParams.set("operation", "searchRetrieve");
    url.searchParams.set("query", queryValue);
    url.searchParams.set("recordSchema", "unimarcXchange");
    url.searchParams.set("maximumRecords", String(maximumRecords));

    const response = await fetchImpl(url, {
      headers: { Accept: "application/xml", "User-Agent": userAgent },
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    if (!response.ok) throw new Error(`La BnF a répondu ${response.status}.`);
    return parseResponse(await response.text(), requestedIsbn);
  }

  async function fetchRecords(
    queryValue: string,
    maximumRecords: number,
    requestedIsbn: string,
  ): Promise<ParsedBnfRecord[]> {
    return (await fetchResponse(queryValue, maximumRecords, requestedIsbn)).records;
  }

  async function findRelatedDescription(record: ParsedBnfRecord): Promise<string | null> {
    const queryValue = relatedQuery(record);
    if (queryValue === null) return null;
    try {
      const candidates = await fetchRecords(
        queryValue,
        RELATED_SEARCH_LIMIT,
        record.metadata.isbn ?? "",
      );
      for (const candidate of candidates) {
        if (!isRelatedEdition(record, candidate)) continue;
        if (hasText(candidate.metadata.description)) return candidate.metadata.description;
      }
    } catch {
      // Le résumé d'une autre édition est un complément : son échec ne bloque pas la notice.
    }
    return null;
  }

  async function withDescription(record: ParsedBnfRecord): Promise<BookMetadata> {
    if (hasText(record.metadata.description)) return record.metadata;
    const description = await findRelatedDescription(record);
    return description === null ? record.metadata : { ...record.metadata, description };
  }

  async function searchText(query: string): Promise<BookMetadata[]> {
    const term = sanitizeQueryTerm(query);
    const normalizedTerm = term === null ? "" : normalizedKey(term);
    if (term === null || normalizedTerm.length < 3) return [];
    const cacheKey = `text:${normalizedTerm}`;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > now()) return cached.results;

    const [titleResult, authorResult] = await Promise.allSettled([
      fetchResponse(`bib.title all "${term}"`, TEXT_SEARCH_CANDIDATE_LIMIT, null, textTimeoutMs),
      fetchResponse(`bib.author all "${term}"`, TEXT_SEARCH_CANDIDATE_LIMIT, null, textTimeoutMs),
    ]);
    if (titleResult.status === "rejected" && authorResult.status === "rejected") {
      throw titleResult.reason;
    }
    const rankRecords = (
      records: readonly ParsedBnfRecord[],
      origin: BnfTextOrigin,
    ): ParsedBnfRecord[] =>
      records
        .map((record, index) => ({
          record,
          index,
          score: textRelevance(record.metadata, normalizedTerm, origin),
        }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map(({ record }) => record);
    const titleRecords = rankRecords(
      titleResult.status === "fulfilled" ? titleResult.value.records : [],
      "title",
    );
    const authorRecords = rankRecords(
      authorResult.status === "fulfilled" ? authorResult.value.records : [],
      "author",
    );
    const titleCount = titleResult.status === "fulfilled" ? titleResult.value.count : 0;
    const authorCount = authorResult.status === "fulfilled" ? authorResult.value.count : 0;
    const ordered = titleCount >= authorCount
      ? [titleRecords, authorRecords]
      : [authorRecords, titleRecords];
    const results: BookMetadata[] = [];
    const seenIsbns = new Set<string>();
    const seenTitleAuthors = new Set<string>();
    for (const record of ordered.flat()) {
      const { metadata } = record;
      const isbn = metadata.isbn === null ? null : normalizeIsbn(metadata.isbn);
      const titleAuthor = `${normalizedKey(metadata.title)}|${normalizedKey(metadata.author)}`;
      if (
        (isbn !== null && seenIsbns.has(isbn)) ||
        seenTitleAuthors.has(titleAuthor)
      ) {
        continue;
      }
      if (isbn !== null) seenIsbns.add(isbn);
      seenTitleAuthors.add(titleAuthor);
      results.push({ ...metadata, source: "BnF" });
      if (results.length >= SEARCH_LIMIT) break;
    }
    cache.set(cacheKey, { expiresAt: now() + cacheTtlMs, results });
    return results;
  }

  async function search(query: string): Promise<BookMetadata[]> {
    const isbn = normalizedIsbnQuery(query.trim());
    if (!isbn) return searchText(query);
    const cached = cache.get(isbn);
    if (cached && cached.expiresAt > now()) return cached.results;

    for (const variant of isbnVariants(isbn)) {
      const records = await fetchRecords(`bib.isbn all "${variant}"`, SEARCH_LIMIT, isbn);
      if (records.length > 0) {
        const results = (await Promise.all(records.map((record) => withDescription(record)))).map(
          (metadata) => ({ ...metadata, source: "BnF" }),
        );
        cache.set(isbn, { expiresAt: now() + cacheTtlMs, results });
        return results;
      }
    }

    cache.set(isbn, { expiresAt: now() + cacheTtlMs, results: [] });
    return [];
  }

  return { search };
}
