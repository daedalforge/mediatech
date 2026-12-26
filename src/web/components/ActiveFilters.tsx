import { RATING_FILTERS, type FacetSelection, type RatingFilter } from "../list-query.js";
import { FilterChip } from "./FilterChip.js";

interface ActiveFiltersProps {
  readonly facets: FacetSelection;
  readonly tagOrder: readonly string[];
  readonly onRemoveTag: (tag: string) => void;
  readonly onRemoveRating: () => void;
}

function ratingLabel(rating: RatingFilter): string {
  return RATING_FILTERS.find((option) => option.key === rating)?.label ?? rating;
}

export function ActiveFilters({
  facets,
  tagOrder,
  onRemoveTag,
  onRemoveRating,
}: ActiveFiltersProps) {
  const selectedTags = tagOrder.filter((tag) => facets.tags.has(tag));
  const hasChips = selectedTags.length > 0 || facets.rating !== "all";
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
    </div>
  );
}
