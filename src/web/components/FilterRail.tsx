import type {
  FacetSelection,
  InfoFilter,
  LoanFilter,
  RatingFilter,
} from "../list-query.js";
import { FacetFilters } from "./FacetFilters.js";

interface FilterRailProps {
  readonly facets: FacetSelection;
  readonly tagOptions: readonly string[];
  readonly tagCounts: Readonly<Record<string, number>>;
  readonly ratingCounts: Readonly<Record<RatingFilter, number>>;
  readonly infoFilter: InfoFilter;
  readonly infoCounts: Readonly<Record<InfoFilter, number>>;
  readonly loanFilter: LoanFilter;
  readonly loanCounts: Readonly<Record<LoanFilter, number>>;
  readonly canClearFilters: boolean;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
  readonly onInfoChange: (filter: InfoFilter) => void;
  readonly onLoanChange: (filter: LoanFilter) => void;
  readonly onClearFilters: () => void;
}

export function FilterRail({
  facets,
  tagOptions,
  tagCounts,
  ratingCounts,
  infoFilter,
  infoCounts,
  loanFilter,
  loanCounts,
  canClearFilters,
  onTagChange,
  onRatingChange,
  onInfoChange,
  onLoanChange,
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
        Les groupes se cumulent ; dans un même groupe, les choix s’additionnent. Le filtre de
        prêt choisit un seul état à la fois ; le filtre d’informations rassemble les livres
        auxquels il manque au moins une information.
      </p>
      <FacetFilters
        facets={facets}
        tagOptions={tagOptions}
        tagCounts={tagCounts}
        ratingCounts={ratingCounts}
        infoFilter={infoFilter}
        infoCounts={infoCounts}
        loanFilter={loanFilter}
        loanCounts={loanCounts}
        onTagChange={onTagChange}
        onRatingChange={onRatingChange}
        onInfoChange={onInfoChange}
        onLoanChange={onLoanChange}
      />
    </aside>
  );
}
