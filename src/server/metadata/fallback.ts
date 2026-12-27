import type { BookMetadata } from "../../shared/api.js";
import { normalizedIsbnQuery } from "./isbn.js";
import type { MetadataProvider } from "./provider.js";

export interface IsbnFallbackOptions {
  readonly primary: MetadataProvider;
  readonly fallback: MetadataProvider;
}

function hasDescription(result: BookMetadata): boolean {
  return (result.description?.trim() ?? "") !== "";
}

function firstDescription(results: readonly BookMetadata[]): string | null {
  for (const result of results) {
    const description = result.description?.trim() ?? "";
    if (description !== "") return description;
  }
  return null;
}

/**
 * Utilise le fournisseur principal puis le repli pour les requêtes ISBN : quand le principal
 * échoue, ne trouve rien, ou renvoie des résultats sans description, le repli est interrogé.
 * Une description manquante est complétée sans écraser celle du principal. Les recherches
 * titre/auteur restent sur le principal.
 */
export function createIsbnFallbackMetadataProvider({
  primary,
  fallback,
}: IsbnFallbackOptions): MetadataProvider {
  return {
    async search(query) {
      if (!normalizedIsbnQuery(query.trim())) return primary.search(query);

      let primaryResults: BookMetadata[] = [];
      let primaryFailed = false;
      let primaryError: unknown = null;
      try {
        primaryResults = await primary.search(query);
      } catch (error) {
        primaryFailed = true;
        primaryError = error;
      }

      if (!primaryFailed && primaryResults.some(hasDescription)) return primaryResults;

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

      const description = firstDescription(fallbackResults);
      if (description === null) return primaryResults;
      return primaryResults.map((result) =>
        hasDescription(result) ? result : { ...result, description },
      );
    },
  };
}
