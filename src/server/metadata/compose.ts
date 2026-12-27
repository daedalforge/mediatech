import {
  createIsbnFallbackMetadataProvider,
  createTextFallbackMetadataProvider,
} from "./fallback.js";
import type { MetadataProvider } from "./provider.js";

export interface MetadataProviderChainOptions {
  readonly bnf: MetadataProvider;
  readonly openLibrary: MetadataProvider;
  readonly openLibraryRelated: MetadataProvider;
  readonly googleBooks: MetadataProvider;
}

/**
 * Ordre pour un ISBN : BnF, Open Library (même édition), Google Books, puis Open Library
 * (autre édition du même ouvrage). Les recherches titre/auteur restent sur Open Library.
 */
export function createMetadataProviderChain(options: MetadataProviderChainOptions): MetadataProvider {
  const text = createTextFallbackMetadataProvider({
    primary: options.openLibrary,
    fallback: options.bnf,
  });
  const bnfThenOpenLibrary = createIsbnFallbackMetadataProvider({
    primary: options.bnf,
    fallback: options.openLibrary,
    text,
  });
  const withGoogle = createIsbnFallbackMetadataProvider({
    primary: bnfThenOpenLibrary,
    fallback: options.googleBooks,
    text,
  });
  return createIsbnFallbackMetadataProvider({
    primary: withGoogle,
    fallback: options.openLibraryRelated,
    text,
  });
}
