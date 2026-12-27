import {
  RATING_FILTERS,
  loanFilterLabel,
  type FacetSelection,
  type LoanFilter,
  type RatingFilter,
} from "../list-query.js";
import { FilterChip } from "./FilterChip.js";

interface ActiveFiltersProps {
  readonly facets: FacetSelection;
  readonly tagOrder: readonly string[];
  readonly loanFilter: LoanFilter;
  readonly onRemoveTag: (tag: string) => void;
  readonly onRemoveRating: () => void;
  readonly onRemoveLoan: () => void;
}

function ratingLabel(rating: RatingFilter): string {
  return RATING_FILTERS.find((option) => option.key === rating)?.label ?? rating;
}

export function ActiveFilters({
  facets,
  tagOrder,
  loanFilter,
  onRemoveTag,
  onRemoveRating,
  onRemoveLoan,
}: ActiveFiltersProps) {
  const selectedTags = tagOrder.filter((tag) => facets.tags.has(tag));
  const hasChips = selectedTags.length > 0 || facets.rating !== "all" || loanFilter !== "all";
  if (!hasChips) return null;

  return (
    <div className="active-filters" role="group" aria-label="Filtres actifs">
      {selectedTags.map((tag) => (
        <FilterChip
          key={tag}
          label={`#${tag}`}
          removeLabel={`Retirer le filtre ${tag}`}
          onRemove={() => onRemoveTag(tag)}
        />
      ))}
      {facets.rating !== "all" ? (
        <FilterChip
          label={ratingLabel(facets.rating)}
          removeLabel={`Retirer le filtre ${ratingLabel(facets.rating)}`}
          onRemove={onRemoveRating}
        />
      ) : null}
      {loanFilter !== "all" ? (
        <FilterChip
          label={loanFilterLabel(loanFilter)}
          removeLabel={`Retirer le filtre ${loanFilterLabel(loanFilter)}`}
          onRemove={onRemoveLoan}
        />
      ) : null}
    </div>
  );
}
