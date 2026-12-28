import { useId } from "react";
import {
  libraryLocationFilterCounts,
  locationOptions,
  type LocationFilter,
} from "../../domain/locations.js";
import type { Book, Library, Location } from "../../domain/types.js";

interface LocationSelectProps {
  readonly libraries: readonly Library[];
  readonly locations: readonly Location[];
  readonly books: readonly Book[];
  readonly filter: LocationFilter;
  readonly onChange: (filter: LocationFilter) => void;
}

function filterValue(filter: LocationFilter): string {
  if (filter.kind === "all") return "all";
  if (filter.kind === "unlocated") return "unlocated";
  if (filter.kind === "library") return `library:${filter.libraryId}`;
  return filter.locationId;
}

function valueFilter(value: string): LocationFilter {
  if (value === "all") return { kind: "all" };
  if (value === "unlocated") return { kind: "unlocated" };
  if (value.startsWith("library:")) {
    return { kind: "library", libraryId: value.slice("library:".length) };
  }
  return { kind: "location", locationId: value };
}

/** Filtre d'emplacement compact pour la feuille de recherche et de filtres mobile. */
export function LocationSelect({
  libraries,
  locations,
  books,
  filter,
  onChange,
}: LocationSelectProps) {
  const selectId = useId();
  const counts = libraryLocationFilterCounts(books, locations, libraries);
  const locationCounts = counts.byLocation;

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
        {libraries.map((library) => {
          const value = `library:${library.id}`;
          const libraryLocations = locations.filter(
            (location) => location.libraryId === library.id,
          );
          return (
            <optgroup key={library.id} label={library.name}>
              <option value={value}>
                {library.name} ({counts.byLibrary.get(library.id) ?? 0})
              </option>
              {locationOptions(libraryLocations).map((node) => (
                <option key={node.id} value={node.id}>
                  {library.name} › {node.label} ({locationCounts.get(node.id) ?? 0})
                </option>
              ))}
            </optgroup>
          );
        })}
      </select>
    </label>
  );
}
