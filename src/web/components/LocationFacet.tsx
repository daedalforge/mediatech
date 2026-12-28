import { useId, useMemo } from "react";
import {
  libraryLocationFilterCounts,
  type LocationFilter,
} from "../../domain/locations.js";
import type { Book, Library, Location } from "../../domain/types.js";
import { LocationRadioTree } from "./LocationRadioTree.js";

interface LocationFacetProps {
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

/** Facette d'emplacement du panneau de filtres : arborescence et compteurs partagés. */
export function LocationFacet({
  libraries,
  locations,
  books,
  filter,
  onChange,
}: LocationFacetProps) {
  const name = useId();
  const counts = useMemo(
    () => libraryLocationFilterCounts(books, locations, libraries),
    [books, libraries, locations],
  );
  const countMap = useMemo(() => {
    const map = new Map<string, number>(counts.byLocation);
    map.set("all", counts.all);
    map.set("unlocated", counts.unlocated);
    for (const [libraryId, count] of counts.byLibrary) {
      map.set(`library:${libraryId}`, count);
    }
    return map;
  }, [counts]);
  return (
    <fieldset className="facet">
      <legend className="facet__legend">
        <span>Emplacement</span>
        <span className="facet__hint">Bibliothèques et sous-niveaux inclus</span>
      </legend>
      <LocationRadioTree
        name={`location-filter-${name}`}
        legend="Filtrer par emplacement"
        libraries={libraries}
        locations={locations}
        value={filterValue(filter)}
        onValueChange={(value) => onChange(valueFilter(value))}
        includeAll
        unlocatedLabel="Non rangés"
        counts={countMap}
      />
    </fieldset>
  );
}
