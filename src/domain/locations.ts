import type { Book, Location, LocationLevel } from "./types.js";

export const MAX_LOCATION_NAME_LENGTH = 80;

/** Nettoie un nom d'emplacement : NFC, espaces réduits. */
export function normalizeLocationName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Deux emplacements frères ne peuvent pas porter le même nom, à la casse près. */
export function sameLocationName(first: string, second: string): boolean {
  return (
    normalizeLocationName(first).toLocaleLowerCase("fr") ===
    normalizeLocationName(second).toLocaleLowerCase("fr")
  );
}

/** Niveau d'un nouvel emplacement selon son parent ; `null` si une étagère ne peut pas avoir d'enfant. */
export function locationLevelForParent(parent: Location | null): LocationLevel | null {
  if (parent === null) return "building";
  if (parent.level === "building") return "room";
  if (parent.level === "room") return "shelf";
  return null;
}

export interface LocationNode extends Location {
  readonly depth: number;
  readonly path: readonly string[];
  readonly pathLabel: string;
  readonly children: readonly LocationNode[];
}

function buildNodes(
  locations: readonly Location[],
  parentId: string | null,
  depth: number,
  path: readonly string[],
  visiting: ReadonlySet<string>,
): LocationNode[] {
  const nodes: LocationNode[] = [];
  for (const location of locations) {
    if (location.parentId !== parentId || visiting.has(location.id)) continue;
    const nextPath = [...path, location.name];
    const nextVisiting = new Set(visiting);
    nextVisiting.add(location.id);
    nodes.push({
      ...location,
      depth,
      path: nextPath,
      pathLabel: nextPath.join(" › "),
      children: buildNodes(locations, location.id, depth + 1, nextPath, nextVisiting),
    });
  }
  return nodes;
}

/** Construit l'arborescence des emplacements dans l'ordre fourni, sans trier. */
export function buildLocationTree(locations: readonly Location[]): LocationNode[] {
  return buildNodes(locations, null, 0, [], new Set());
}

/** Option aplatie d'un sélecteur d'emplacement. */
export interface LocationOption {
  readonly id: string;
  readonly label: string;
  readonly depth: number;
}

function collectOptions(nodes: readonly LocationNode[], options: LocationOption[]): void {
  for (const node of nodes) {
    options.push({ id: node.id, label: node.pathLabel, depth: node.depth });
    collectOptions(node.children, options);
  }
}

/** Liste aplatie des emplacements dans l'ordre de l'arborescence, avec leur chemin lisible. */
export function locationOptions(locations: readonly Location[]): LocationOption[] {
  const options: LocationOption[] = [];
  collectOptions(buildLocationTree(locations), options);
  return options;
}

function collectPathLabels(
  nodes: readonly LocationNode[],
  labels: Map<string, string>,
): void {
  for (const node of nodes) {
    labels.set(node.id, node.pathLabel);
    collectPathLabels(node.children, labels);
  }
}

/** Indexe chaque identifiant d'emplacement vers son chemin lisible. */
export function locationPathLabels(locations: readonly Location[]): ReadonlyMap<string, string> {
  const labels = new Map<string, string>();
  collectPathLabels(buildLocationTree(locations), labels);
  return labels;
}

/** Retourne l'ensemble des identifiants d'un emplacement et de tous ses descendants. */
export function locationSubtreeIds(
  locations: readonly Location[],
  locationId: string,
): ReadonlySet<string> {
  if (!locations.some((location) => location.id === locationId)) return new Set();
  const ids = new Set<string>([locationId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const location of locations) {
      if (location.parentId !== null && ids.has(location.parentId) && !ids.has(location.id)) {
        ids.add(location.id);
        changed = true;
      }
    }
  }
  return ids;
}

/** Compte les livres rangés dans un emplacement ou l'un de ses descendants. */
export function countBooksInLocation(
  books: readonly Book[],
  locations: readonly Location[],
  locationId: string,
): number {
  const ids = locationSubtreeIds(locations, locationId);
  return books.filter((book) => book.locationId !== null && ids.has(book.locationId)).length;
}

/** Compte les livres sans emplacement. */
export function countUnlocatedBooks(books: readonly Book[]): number {
  return books.filter((book) => book.locationId === null).length;
}

/** Compteurs du filtre d'emplacement : total, non rangés et chaque emplacement (sous-niveaux compris). */
export interface LocationFilterCounts {
  readonly all: number;
  readonly unlocated: number;
  readonly byLocation: ReadonlyMap<string, number>;
}

export function locationFilterCounts(
  books: readonly Book[],
  locations: readonly Location[],
): LocationFilterCounts {
  const byLocation = new Map<string, number>();
  for (const location of locations) {
    byLocation.set(location.id, countBooksInLocation(books, locations, location.id));
  }
  return {
    all: books.length,
    unlocated: countUnlocatedBooks(books),
    byLocation,
  };
}

/** Combinaison d'un filtre de liste par emplacement. */
export type LocationFilter =
  | { readonly kind: "all" }
  | { readonly kind: "unlocated" }
  | { readonly kind: "location"; readonly locationId: string };

/** Indique si un livre correspond au filtre d'emplacement courant. */
export function matchesLocationFilter(
  book: Book,
  locations: readonly Location[],
  filter: LocationFilter,
): boolean {
  if (filter.kind === "all") return true;
  if (filter.kind === "unlocated") return book.locationId === null;
  if (book.locationId === null) return false;
  return locationSubtreeIds(locations, filter.locationId).has(book.locationId);
}

/** Chemin lisible d'un emplacement, ou `null` s'il est inconnu. */
export function locationPath(locations: readonly Location[], locationId: string): string | null {
  return locationPathLabels(locations).get(locationId) ?? null;
}
