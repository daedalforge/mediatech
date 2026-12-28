import { useId, type ReactNode } from "react";
import { FILTERS, FILTER_ORDER, type FilterKey } from "../filters.js";
import {
  INFO_FILTERS,
  LOAN_FILTERS,
  RATING_FILTERS,
  type InfoFilter,
  type LoanFilter,
  type FacetSelection,
  type RatingFilter,
} from "../list-query.js";

interface FacetFiltersProps {
  readonly status: FilterKey;
  readonly statusCounts: Readonly<Record<FilterKey, number>>;
  readonly onStatusChange: (filter: FilterKey) => void;
  /** Contrôle d'emplacement partagé (arborescence desktop ou sélecteur mobile). */
  readonly locationFilters: ReactNode;
  readonly facets: FacetSelection;
  readonly tagOptions: readonly string[];
  readonly tagCounts: Readonly<Record<string, number>>;
  readonly ratingCounts: Readonly<Record<RatingFilter, number>>;
  readonly infoFilter: InfoFilter;
  readonly infoCounts: Readonly<Record<InfoFilter, number>>;
  readonly loanFilter: LoanFilter;
  readonly loanCounts: Readonly<Record<LoanFilter, number>>;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
  readonly onInfoChange: (filter: InfoFilter) => void;
  readonly onLoanChange: (filter: LoanFilter) => void;
}

export function FacetFilters({
  status,
  statusCounts,
  onStatusChange,
  locationFilters,
  facets,
  tagOptions,
  tagCounts,
  ratingCounts,
  infoFilter,
  infoCounts,
  loanFilter,
  loanCounts,
  onTagChange,
  onRatingChange,
  onInfoChange,
  onLoanChange,
}: FacetFiltersProps) {
  const uid = useId();
  const statusName = `status-${uid}`;
  const ratingName = `rating-${uid}`;
  const infoName = `info-${uid}`;
  const loanName = `loan-${uid}`;

  return (
    <div className="facets">
      <fieldset className="facet">
        <legend className="facet__legend">Statut</legend>
        <div className="facet__options">
          {FILTER_ORDER.map((option) => (
            <label className="check-row" key={option}>
              <input
                type="radio"
                name={statusName}
                checked={status === option}
                onChange={() => onStatusChange(option)}
              />
              <span className="check-row__label">{FILTERS[option].tabLabel}</span>
              <span className="check-row__count">{statusCounts[option]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {locationFilters}

      <fieldset className="facet">
        <legend className="facet__legend">
          <span>Tags</span>
          <span className="facet__hint">Types et thèmes, au moins un</span>
        </legend>
        {tagOptions.length === 0 ? (
          <p className="facet__empty">Aucun tag pour l’instant.</p>
        ) : (
          <div className="facet__options facet__options--columns facet__tags">
            {tagOptions.map((tag) => (
              <label className="check-row" key={tag}>
                <input
                  type="checkbox"
                  checked={facets.tags.has(tag)}
                  onChange={(event) => onTagChange(tag, event.target.checked)}
                />
                <span className="check-row__label">#{tag}</span>
                <span className="check-row__count">{tagCounts[tag] ?? 0}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="facet">
        <legend className="facet__legend">Note</legend>
        <div className="facet__options">
          {RATING_FILTERS.map((option) => (
            <label className="check-row" key={option.key}>
              <input
                type="radio"
                name={ratingName}
                checked={facets.rating === option.key}
                onChange={() => onRatingChange(option.key)}
              />
              <span className="check-row__label">{option.label}</span>
              <span className="check-row__count">{ratingCounts[option.key]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="facet">
        <legend className="facet__legend">
          <span>Informations</span>
          <span className="facet__hint">
            Auteur, ISBN, tags, description, couverture ou emplacement
          </span>
        </legend>
        <div className="facet__options">
          {INFO_FILTERS.map((option) => (
            <label className="check-row" key={option.key}>
              <input
                type="radio"
                name={infoName}
                checked={infoFilter === option.key}
                onChange={() => onInfoChange(option.key)}
              />
              <span className="check-row__label">{option.label}</span>
              <span className="check-row__count">{infoCounts[option.key]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="facet">
        <legend className="facet__legend">Prêt</legend>
        <div className="facet__options">
          {LOAN_FILTERS.map((option) => (
            <label className="check-row" key={option.key}>
              <input
                type="radio"
                name={loanName}
                checked={loanFilter === option.key}
                onChange={() => onLoanChange(option.key)}
              />
              <span className="check-row__label">{option.label}</span>
              <span className="check-row__count">{loanCounts[option.key]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
