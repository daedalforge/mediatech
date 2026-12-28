import {
  RATING_FILTERS,
  infoFilterLabel,
  loanFilterLabel,
  type FacetSelection,
  type InfoFilter,
  type LoanFilter,
  type RatingFilter,
} from "../list-query.js";
import { FILTERS, type FilterKey } from "../filters.js";
import { FilterChip } from "./FilterChip.js";

interface ActiveFiltersProps {
  readonly status: FilterKey;
  readonly locationLabel: string | null;
  readonly facets: FacetSelection;
  readonly tagOrder: readonly string[];
  readonly infoFilter: InfoFilter;
  readonly loanFilter: LoanFilter;
  readonly onRemoveStatus: () => void;
  readonly onRemoveLocation: () => void;
  readonly onRemoveTag: (tag: string) => void;
  readonly onRemoveRating: () => void;
  readonly onRemoveInfo: () => void;
  readonly onRemoveLoan: () => void;
}

function ratingLabel(rating: RatingFilter): string {
  return RATING_FILTERS.find((option) => option.key === rating)?.label ?? rating;
}

export function ActiveFilters({
  status,
  locationLabel,
  facets,
  tagOrder,
  infoFilter,
  loanFilter,
  onRemoveStatus,
  onRemoveLocation,
  onRemoveTag,
  onRemoveRating,
  onRemoveInfo,
  onRemoveLoan,
}: ActiveFiltersProps) {
  const selectedTags = tagOrder.filter((tag) => facets.tags.has(tag));
  const hasChips =
    status !== "all" ||
    locationLabel !== null ||
    selectedTags.length > 0 ||
    facets.rating !== "all" ||
    infoFilter !== "all" ||
    loanFilter !== "all";
  if (!hasChips) return null;

  return (
    <div className="active-filters" role="group" aria-label="Filtres actifs">
      {status !== "all" ? (
        <FilterChip
          label={FILTERS[status].tabLabel}
          removeLabel={`Retirer le filtre ${FILTERS[status].tabLabel}`}
          onRemove={onRemoveStatus}
        />
      ) : null}
      {locationLabel !== null ? (
        <FilterChip
          label={locationLabel}
          removeLabel="Retirer le filtre d’emplacement"
          onRemove={onRemoveLocation}
        />
      ) : null}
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
      {infoFilter !== "all" ? (
        <FilterChip
          label={infoFilterLabel(infoFilter)}
          removeLabel={`Retirer le filtre ${infoFilterLabel(infoFilter)}`}
          onRemove={onRemoveInfo}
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
