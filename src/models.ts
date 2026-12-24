export type MediaType = "book" | "movie" | "music" | "game" | "podcast";

export interface MediaItem {
  id: string;
  title: string;
  type: MediaType;
  collections: string[];
  addedAt: string;
}

export interface Library {
  items: MediaItem[];
}

export function createItem(
  title: string,
  type: MediaType,
  collections: string[] = [],
): MediaItem {
  return {
    id: crypto.randomUUID(),
    title,
    type,
    collections,
    addedAt: new Date().toISOString(),
  };
}