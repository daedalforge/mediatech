import type { BookType } from "../../domain/types.js";
import type {
  FacetSelection,
  RatingFilter,
} from "../list-query.js";
import { FacetFilters } from "./FacetFilters.js";

interface FilterRailProps {
  readonly facets: FacetSelection;
  readonly typeCounts: Readonly<Record<BookType, number>>;
  readonly tagOptions: readonly string[];
  readonly tagCounts: Readonly<Record<string, number>>;
  readonly ratingCounts: Readonly<Record<RatingFilter, number>>;
  readonly canClearFilters: boolean;
  readonly onTypeChange: (type: BookType, checked: boolean) => void;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
  readonly onClearFilters: () => void;
}

export function FilterRail({
  facets,
  typeCounts,
  tagOptions,
  tagCounts,
  ratingCounts,
  canClearFilters,
  onTypeChange,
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
        typeCounts={typeCounts}
        tagOptions={tagOptions}
        tagCounts={tagCounts}
        ratingCounts={ratingCounts}
        onTypeChange={onTypeChange}
        onTagChange={onTagChange}
        onRatingChange={onRatingChange}
      />
    </aside>
  );
}
