import { useId, useMemo } from "react";
import {
  locationFilterCounts,
  type LocationFilter,
} from "../../domain/locations.js";
import type { Book, Location } from "../../domain/types.js";
import { LocationRadioTree } from "./LocationRadioTree.js";

interface LocationFacetProps {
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

/** Facette d'emplacement du panneau de filtres : arborescence et compteurs partagés. */
export function LocationFacet({ locations, books, filter, onChange }: LocationFacetProps) {
  const name = useId();
  const counts = useMemo(
    () => locationFilterCounts(books, locations),
    [books, locations],
  );
  const countMap = useMemo(() => {
    const map = new Map<string, number>(counts.byLocation);
    map.set("all", counts.all);
    map.set("unlocated", counts.unlocated);
    return map;
  }, [counts]);
  return (
    <fieldset className="facet">
      <legend className="facet__legend">
        <span>Emplacement</span>
        <span className="facet__hint">Sous-niveaux inclus</span>
      </legend>
      <LocationRadioTree
        name={`location-filter-${name}`}
        legend="Filtrer par emplacement"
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
