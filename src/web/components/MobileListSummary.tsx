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
import { plural } from "../format.js";
import { FilterChip } from "./FilterChip.js";

interface MobileListSummaryProps {
  readonly query: string;
  readonly status: FilterKey;
  readonly facets: FacetSelection;
  readonly tagOrder: readonly string[];
  readonly locationLabel: string | null;
  readonly infoFilter: InfoFilter;
  readonly loanFilter: LoanFilter;
  readonly visibleCount: number;
  readonly canClearFilters: boolean;
  readonly onRemoveQuery: () => void;
  readonly onRemoveStatus: () => void;
  readonly onRemoveTag: (tag: string) => void;
  readonly onRemoveRating: () => void;
  readonly onRemoveLocation: () => void;
  readonly onRemoveInfo: () => void;
  readonly onRemoveLoan: () => void;
  readonly onClearFilters: () => void;
}

function ratingLabel(rating: RatingFilter): string {
  return RATING_FILTERS.find((option) => option.key === rating)?.label ?? rating;
}

/** Résumé compact des critères actifs au-dessus de la liste mobile. */
export function MobileListSummary({
  query,
  status,
  facets,
  tagOrder,
  locationLabel,
  infoFilter,
  loanFilter,
  visibleCount,
  canClearFilters,
  onRemoveQuery,
  onRemoveStatus,
  onRemoveTag,
  onRemoveRating,
  onRemoveLocation,
  onRemoveInfo,
  onRemoveLoan,
  onClearFilters,
}: MobileListSummaryProps) {
  const trimmedQuery = query.trim();
  const selectedTags = tagOrder.filter((tag) => facets.tags.has(tag));
  const hasCriteria =
    trimmedQuery !== "" ||
    status !== "all" ||
    selectedTags.length > 0 ||
    facets.rating !== "all" ||
    locationLabel !== null ||
    infoFilter !== "all" ||
    loanFilter !== "all";
  if (!hasCriteria) return null;

  return (
    <div className="mobile-summary">
      <p className="results-count" role="status" aria-live="polite" aria-atomic="true">
        {plural(visibleCount, "résultat", "résultats")}
      </p>
      <div className="active-filters" role="group" aria-label="Filtres actifs">
        {trimmedQuery !== "" ? (
          <FilterChip
            label={`« ${trimmedQuery} »`}
            removeLabel="Effacer la recherche"
            onRemove={onRemoveQuery}
          />
        ) : null}
        {status !== "all" ? (
          <FilterChip
            label={FILTERS[status].tabLabel}
            removeLabel={`Retirer le filtre ${FILTERS[status].tabLabel}`}
            onRemove={onRemoveStatus}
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
        {locationLabel !== null ? (
          <FilterChip
            label={locationLabel}
            removeLabel="Retirer le filtre d’emplacement"
            onRemove={onRemoveLocation}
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
        {canClearFilters ? (
          <button className="linklike results-clear" type="button" onClick={onClearFilters}>
            Effacer les filtres
          </button>
        ) : null}
      </div>
    </div>
  );
}
