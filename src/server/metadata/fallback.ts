import { normalizedIsbnQuery } from "./isbn.js";
import type { MetadataProvider } from "./provider.js";

export interface IsbnFallbackOptions {
  readonly primary: MetadataProvider;
  readonly fallback: MetadataProvider;
}

/**
 * Utilise le fournisseur principal, puis le fournisseur de repli uniquement pour les
 * requêtes ISBN sans résultat (ou en erreur). Les recherches titre/auteur restent sur le principal.
 */
export function createIsbnFallbackMetadataProvider({ primary, fallback }: IsbnFallbackOptions): MetadataProvider {
  return {
    async search(query) {
      if (!normalizedIsbnQuery(query.trim())) return primary.search(query);

      try {
        const primaryResults = await primary.search(query);
        if (primaryResults.length > 0) return primaryResults;
      } catch (primaryError) {
        const fallbackResults = await fallback.search(query);
        if (fallbackResults.length > 0) return fallbackResults;
        throw primaryError;
      }

      return fallback.search(query);
    },
  };
}
