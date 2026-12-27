import type { BookMetadata } from "../../shared/api.js";
import { normalizedIsbnQuery } from "./isbn.js";
import type { MetadataProvider } from "./provider.js";

export interface IsbnFallbackOptions {
  readonly primary: MetadataProvider;
  readonly fallback: MetadataProvider;
  /** Fournisseur des recherches qui ne portent pas sur un ISBN ; le principal par défaut. */
  readonly text?: MetadataProvider;
}

export interface TextFallbackOptions {
  readonly primary: MetadataProvider;
  readonly fallback: MetadataProvider;
}

function hasText(value: string | null): boolean {
  return (value?.trim() ?? "") !== "";
}

function isComplete(result: BookMetadata): boolean {
  return hasText(result.author) && hasText(result.description) && result.tags.length > 0;
}

function firstAuthor(results: readonly BookMetadata[]): string | null {
  for (const result of results) {
    if (hasText(result.author)) return result.author;
  }
  return null;
}

function firstDescription(results: readonly BookMetadata[]): string | null {
  for (const result of results) {
    if (hasText(result.description)) return result.description?.trim() ?? null;
  }
  return null;
}

function firstTags(results: readonly BookMetadata[]): readonly string[] | null {
  for (const result of results) {
    if (result.tags.length > 0) return result.tags;
  }
  return null;
}

/**
 * Utilise le fournisseur principal puis le repli pour les requêtes ISBN : quand le principal
 * échoue, ne trouve rien, ou renvoie des résultats incomplets, le repli est interrogé.
 * Les champs manquants (auteur, description, tags) sont complétés sans écraser ceux du
 * principal. Les recherches titre/auteur passent par le fournisseur texte, le principal par défaut.
 */
export function createIsbnFallbackMetadataProvider({
  primary,
  fallback,
  text,
}: IsbnFallbackOptions): MetadataProvider {
  const textProvider = text ?? primary;
  return {
    async search(query) {
      if (!normalizedIsbnQuery(query.trim())) return textProvider.search(query);

      let primaryResults: BookMetadata[] = [];
      let primaryFailed = false;
      let primaryError: unknown = null;
      try {
        primaryResults = await primary.search(query);
      } catch (error) {
        primaryFailed = true;
        primaryError = error;
      }

      if (!primaryFailed && primaryResults.length > 0 && primaryResults.every(isComplete)) {
        return primaryResults;
      }

      let fallbackResults: BookMetadata[];
      try {
        fallbackResults = await fallback.search(query);
      } catch (fallbackError) {
        if (!primaryFailed && primaryResults.length > 0) return primaryResults;
        throw fallbackError;
      }

      if (primaryFailed) {
        if (fallbackResults.length > 0) return fallbackResults;
        throw primaryError;
      }

      if (primaryResults.length === 0) return fallbackResults;

      const author = firstAuthor(fallbackResults);
      const description = firstDescription(fallbackResults);
      const tags = firstTags(fallbackResults);
      if (author === null && description === null && tags === null) return primaryResults;
      return primaryResults.map((result) => ({
        ...result,
        author: hasText(result.author) ? result.author : (author ?? result.author),
        description: hasText(result.description)
          ? result.description
          : (description ?? result.description),
        tags: result.tags.length > 0 ? result.tags : (tags ?? result.tags),
      }));
    },
  };
}

/**
 * Pour les recherches texte : tente le fournisseur principal, puis le repli
 * quand le principal échoue ou ne trouve rien.
 */
export function createTextFallbackMetadataProvider({
  primary,
  fallback,
}: TextFallbackOptions): MetadataProvider {
  return {
    async search(query) {
      let primaryError: unknown = null;
      try {
        const primaryResults = await primary.search(query);
        if (primaryResults.length > 0) return primaryResults;
      } catch (error) {
        primaryError = error;
      }
      try {
        return await fallback.search(query);
      } catch (fallbackError) {
        throw primaryError ?? fallbackError;
      }
    },
  };
}
