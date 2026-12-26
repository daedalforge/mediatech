import type {
  FacetSelection,
  RatingFilter,
} from "../list-query.js";
import { FacetFilters } from "./FacetFilters.js";

interface FilterRailProps {
  readonly facets: FacetSelection;
  readonly tagOptions: readonly string[];
  readonly tagCounts: Readonly<Record<string, number>>;
  readonly ratingCounts: Readonly<Record<RatingFilter, number>>;
  readonly canClearFilters: boolean;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
  readonly onClearFilters: () => void;
}

export function FilterRail({
  facets,
  tagOptions,
  tagCounts,
  ratingCounts,
  canClearFilters,
  onTagChange,
  onRatingChange,
  onClearFilters,
}: FilterRailProps) {
  return (
    <aside className="filter-rail" aria-labelledby="filter-rail-title">
      <div className="filter-rail__head">
        <h2 className="filter-rail__title" id="filter-rail-title">Filtres</h2>
        <button
          className="filter-rail__reset"
          type="button"
          onClick={onClearFilters}
          disabled={!canClearFilters}
        >
          Réinitialiser
        </button>
      </div>
      <p className="filter-rail__hint">
        Les groupes se cumulent ; dans un même groupe, les choix s’additionnent.
      </p>
      <FacetFilters
        facets={facets}
        tagOptions={tagOptions}
        tagCounts={tagCounts}
        ratingCounts={ratingCounts}
        onTagChange={onTagChange}
        onRatingChange={onRatingChange}
      />
    </aside>
  );
}
