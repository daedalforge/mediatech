import { useId } from "react";
import {
  buildLocationTree,
  countBooksInLocation,
  countUnlocatedBooks,
  type LocationFilter,
  type LocationNode,
} from "../../domain/locations.js";
import type { Book, Location } from "../../domain/types.js";

interface LocationSelectProps {
  readonly locations: readonly Location[];
  readonly books: readonly Book[];
  readonly filter: LocationFilter;
  readonly onChange: (filter: LocationFilter) => void;
}

function filterValue(filter: LocationFilter): string {
  if (filter.kind === "all") return "all";
  if (filter.kind === "unlocated") return "unlocated";
  return filter.locationId;
}

function valueFilter(value: string): LocationFilter {
  if (value === "all") return { kind: "all" };
  if (value === "unlocated") return { kind: "unlocated" };
  return { kind: "location", locationId: value };
}

function flatten(nodes: readonly LocationNode[]): LocationNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

/** Filtre d'emplacement compact pour la feuille de recherche et de filtres mobile. */
export function LocationSelect({ locations, books, filter, onChange }: LocationSelectProps) {
  const selectId = useId();
  const nodes = flatten(buildLocationTree(locations));
  const counts = new Map<string, number>();
  counts.set("all", books.length);
  counts.set("unlocated", countUnlocatedBooks(books));
  for (const node of nodes) {
    counts.set(node.id, countBooksInLocation(books, locations, node.id));
  }

  return (
    <label className="sort-field mobile-location-filter" htmlFor={selectId}>
      <span className="sort-field__label">Emplacement</span>
      <select
        className="sort-select"
        id={selectId}
        aria-label="Filtrer par emplacement"
        value={filterValue(filter)}
        onChange={(event) => onChange(valueFilter(event.target.value))}
      >
        <option value="all">Tous les emplacements ({counts.get("all") ?? 0})</option>
        <option value="unlocated">Non rangés ({counts.get("unlocated") ?? 0})</option>
        {nodes.map((node) => (
          <option key={node.id} value={node.id}>
            {node.pathLabel} ({counts.get(node.id) ?? 0})
          </option>
        ))}
      </select>
    </label>
  );
}
