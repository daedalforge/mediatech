import { planBookEnrichment, type BookEnrichmentPatch, type EnrichableBook } from "../../domain/enrichment.js";
import { normalizeIsbn } from "../../domain/isbn.js";
import type { BookMetadata } from "../../shared/api.js";
import { coverUrlForIsbn } from "../../shared/covers.js";
import type { CoverService } from "../covers/service.js";
import type { MetadataProvider } from "../metadata/provider.js";

export interface ExistingBooksEnrichmentOptions {
  readonly books: {
    listEnrichmentCandidates(): EnrichableBook[];
    saveEnrichment(id: string, patch: BookEnrichmentPatch | null, checkedAt: string | null): void;
  };
  readonly metadata: Pick<MetadataProvider, "search">;
  readonly covers: Pick<CoverService, "resolve">;
  readonly now: () => Date;
  /** Nombre de livres traités en parallèle ; les fournisseurs ont leurs propres délais. */
  readonly concurrency?: number;
}

export interface ExistingBooksEnrichmentSummary {
  readonly candidates: number;
  readonly checked: number;
  readonly updated: number;
  readonly failed: number;
}

interface EnrichmentOutcome {
  readonly checked: boolean;
  readonly updated: boolean;
  readonly failed: boolean;
}

function hasText(value: string | null): boolean {
  return value !== null && value.trim() !== "";
}

function metadataNeeded(book: EnrichableBook): boolean {
  return book.author.trim() === "" || !hasText(book.description) || book.tags.length === 0;
}

function pickMetadata(results: readonly BookMetadata[], isbn: string): BookMetadata | null {
  return (
    results.find((result) => result.isbn !== null && normalizeIsbn(result.isbn) === isbn) ??
    results[0] ??
    null
  );
}

/**
 * Reprend les livres existants une seule fois : complète auteur, description, tags et
 * couverture depuis l'ISBN sans écraser les valeurs déjà saisies. Un fournisseur en panne
 * laisse la reprise non marquée pour une nouvelle tentative au prochain démarrage.
 */
export async function enrichExistingBooks(
  options: ExistingBooksEnrichmentOptions,
): Promise<ExistingBooksEnrichmentSummary> {
  const candidates = options.books.listEnrichmentCandidates();
  let checked = 0;
  let updated = 0;
  let failed = 0;

  async function enrich(book: EnrichableBook): Promise<EnrichmentOutcome> {
    const compact = normalizeIsbn(book.isbn ?? "");
    if (compact === null) {
      options.books.saveEnrichment(book.id, null, options.now().toISOString());
      return { checked: true, updated: false, failed: false };
    }

    const withMetadata = metadataNeeded(book);
    const withCover = !hasText(book.cover);
    if (!withMetadata && !withCover) {
      options.books.saveEnrichment(book.id, null, options.now().toISOString());
      return { checked: true, updated: false, failed: false };
    }

    let metadata: BookMetadata | null = null;
    let metadataFailed = false;
    if (withMetadata) {
      try {
        metadata = pickMetadata(await options.metadata.search(compact), compact);
      } catch {
        metadataFailed = true;
      }
    }

    let cover: string | null = null;
    let coverFailed = false;
    if (withCover) {
      try {
        const image = await options.covers.resolve(compact);
        if (image) cover = coverUrlForIsbn(compact);
      } catch {
        coverFailed = true;
      }
    }

    const patch = planBookEnrichment(book, {
      author: metadata?.author ?? "",
      description: metadata?.description ?? null,
      tags: metadata?.tags ?? [],
      cover,
    });
    const complete = !metadataFailed && !coverFailed;
    options.books.saveEnrichment(book.id, patch, complete ? options.now().toISOString() : null);
    return { checked: complete, updated: patch !== null, failed: metadataFailed || coverFailed };
  }

  const concurrency = Math.max(1, Math.floor(options.concurrency ?? 3));
  for (let index = 0; index < candidates.length; index += concurrency) {
    const chunk = candidates.slice(index, index + concurrency);
    const outcomes = await Promise.all(chunk.map((book) => enrich(book)));
    for (const outcome of outcomes) {
      if (outcome.checked) checked += 1;
      if (outcome.updated) updated += 1;
      if (outcome.failed) failed += 1;
    }
  }

  return { candidates: candidates.length, checked, updated, failed };
}
