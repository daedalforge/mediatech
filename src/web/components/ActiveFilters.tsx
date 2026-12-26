import { RATING_FILTERS, type FacetSelection, type RatingFilter } from "../list-query.js";
import { Icon } from "../icons.js";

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
        <span className="filter-chip" key={tag}>
          <span>#{tag}</span>
          <button
            className="filter-chip__remove"
            type="button"
            onClick={() => onRemoveTag(tag)}
            aria-label={`Retirer le filtre ${tag}`}
          >
            <Icon name="i-x" />
          </button>
        </span>
      ))}
      {facets.rating !== "all" ? (
        <span className="filter-chip">
          <span>{ratingLabel(facets.rating)}</span>
          <button
            className="filter-chip__remove"
            type="button"
            onClick={onRemoveRating}
            aria-label={`Retirer le filtre ${ratingLabel(facets.rating)}`}
          >
            <Icon name="i-x" />
          </button>
        </span>
      ) : null}
    </div>
  );
}
