import { useId } from "react";
import { BOOK_TYPES, BOOK_TYPE_LABELS, type BookType } from "../../domain/types.js";
import {
  RATING_FILTERS,
  type FacetSelection,
  type RatingFilter,
} from "../list-query.js";

interface FacetFiltersProps {
  readonly facets: FacetSelection;
  readonly typeCounts: Readonly<Record<BookType, number>>;
  readonly tagOptions: readonly string[];
  readonly tagCounts: Readonly<Record<string, number>>;
  readonly ratingCounts: Readonly<Record<RatingFilter, number>>;
  readonly onTypeChange: (type: BookType, checked: boolean) => void;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
}

export function FacetFilters({
  facets,
  typeCounts,
  tagOptions,
  tagCounts,
  ratingCounts,
  onTypeChange,
  onTagChange,
  onRatingChange,
}: FacetFiltersProps) {
  const uid = useId();
  const ratingName = `rating-${uid}`;

  return (
    <div className="facets">
      <fieldset className="facet">
        <legend className="facet__legend">
          <span>Type</span>
          <span className="facet__hint">Plusieurs choix</span>
        </legend>
        <div className="facet__options">
          {BOOK_TYPES.map((type) => (
            <label className="check-row" key={type}>
              <input
                type="checkbox"
                checked={facets.types.has(type)}
                onChange={(event) => onTypeChange(type, event.target.checked)}
              />
              <span className="check-row__label">{BOOK_TYPE_LABELS[type]}</span>
              <span className="check-row__count">{typeCounts[type]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="facet">
        <legend className="facet__legend">
          <span>Tags</span>
          <span className="facet__hint">Au moins un</span>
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
    </div>
  );
}
