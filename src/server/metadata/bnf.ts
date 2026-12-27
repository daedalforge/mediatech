import { XMLParser, XMLValidator } from "fast-xml-parser";
import { isbn10FromIsbn13, isbn13FromIsbn10 } from "../../domain/isbn.js";
import type { BookMetadata } from "../../shared/api.js";
import { composeSeriesTitle, metadataTags } from "./format.js";
import { normalizedIsbnQuery } from "./isbn.js";
import type { FetchLike, MetadataProvider } from "./provider.js";
import { cleanOptionalText } from "./text.js";

export interface BnFMetadataProviderOptions {
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  readonly cacheTtlMs?: number;
  readonly now?: () => number;
  readonly userAgent?: string;
  readonly baseUrl?: string;
}

const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_USER_AGENT = "Mediatech/0.2 (carnet de lecture personnel)";
const DEFAULT_BASE_URL = "https://catalogue.bnf.fr";
const SEARCH_LIMIT = 5;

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

/** L'ISBN fourni puis son équivalent 10/13 : certaines notices anciennes ne sont indexées que sous une forme. */
function isbnVariants(isbn: string): readonly string[] {
  const alternate =
    isbn.length === 13 ? isbn10FromIsbn13(isbn) : isbn13FromIsbn10(isbn);
  return alternate === null || alternate === isbn ? [isbn] : [isbn, alternate];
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

function parseMarcRecord(marc: XmlObject, requestedIsbn: string): BookMetadata | null {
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
      return name ? [{ name, role: fieldValue(field, "4") ?? "" }] : [];
    });
  const eligiblePeople = people.filter((person) => person.role === "" || INCLUDED_ROLES.has(person.role));
  const authorNames = Array.from(new Set((eligiblePeople.length > 0 ? eligiblePeople : people).map((person) => person.name)));
  const author = cleanOptionalText(authorNames.join(", "), 80) ?? "";

  const summary = cleanOptionalText(fieldValue(fields.find((field) => field.tag === "330"), "a"), 700);
  const subjects = fields
    .filter((field) => SUBJECT_TAGS.has(field.tag))
    .flatMap((field) => field.subfields.filter((subfield) => subfield.code === "a").map((subfield) => subfield.value));
  const typeTag = inferTypeTagFromSubjects(subjects);
  const collection = collectionTitle(fields);
  const series = seriesTitle(fields);
  const tags = metadataTags({
    type: typeTag,
    series: series === null ? [] : [series],
    collection: collection === null ? [] : [collection],
    subjects,
  });
  const title = composeSeriesTitle(series === null ? [] : [series], baseTitle) ?? baseTitle;

  return {
    title,
    author,
    isbn: requestedIsbn,
    description: summary,
    tags,
    cover: null,
  };
}

function parseResponse(xml: string, requestedIsbn: string): BookMetadata[] {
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
  if (count === "0") return [];

  const records = asObject(response.records);
  if (!records) throw new Error("Réponse BnF invalide.");

  return asArray(records.record)
    .flatMap((wrapper) => {
      const recordData = asObject(asObject(wrapper)?.recordData);
      const marc = asObject(asArray(recordData?.record)[0]);
      return marc ? [marc] : [];
    })
    .flatMap((marc) => {
      const result = parseMarcRecord(marc, requestedIsbn);
      return result ? [result] : [];
    });
}

export function createBnFMetadataProvider(options: BnFMetadataProviderOptions = {}): MetadataProvider {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
  const cache = new Map<string, { expiresAt: number; results: BookMetadata[] }>();

  async function search(query: string): Promise<BookMetadata[]> {
    const isbn = normalizedIsbnQuery(query.trim());
    if (!isbn) return [];
    const cached = cache.get(isbn);
    if (cached && cached.expiresAt > now()) return cached.results;

    for (const variant of isbnVariants(isbn)) {
      const url = new URL("/api/SRU", baseUrl);
      url.searchParams.set("version", "1.2");
      url.searchParams.set("operation", "searchRetrieve");
      url.searchParams.set("query", `bib.isbn all \"${variant}\"`);
      url.searchParams.set("recordSchema", "unimarcXchange");
      url.searchParams.set("maximumRecords", String(SEARCH_LIMIT));

      const response = await fetchImpl(url, {
        headers: { Accept: "application/xml", "User-Agent": userAgent },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`La BnF a répondu ${response.status}.`);
      const results = parseResponse(await response.text(), isbn);
      if (results.length > 0) {
        cache.set(isbn, { expiresAt: now() + cacheTtlMs, results });
        return results;
      }
    }

    cache.set(isbn, { expiresAt: now() + cacheTtlMs, results: [] });
    return [];
  }

  return { search };
}
