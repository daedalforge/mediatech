import { useId } from "react";
import {
  locationFilterCounts,
  locationOptions,
  type LocationFilter,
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

/** Filtre d'emplacement compact pour la feuille de recherche et de filtres mobile. */
export function LocationSelect({ locations, books, filter, onChange }: LocationSelectProps) {
  const selectId = useId();
  const nodes = locationOptions(locations);
  const counts = locationFilterCounts(books, locations);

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
        <option value="all">Tous les emplacements ({counts.all})</option>
        <option value="unlocated">Non rangés ({counts.unlocated})</option>
        {nodes.map((node) => (
          <option key={node.id} value={node.id}>
            {node.label} ({counts.byLocation.get(node.id) ?? 0})
          </option>
        ))}
      </select>
    </label>
  );
}
