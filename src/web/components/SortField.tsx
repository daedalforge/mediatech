import { BOOK_SORTS, SORT_GROUPS, type BookSort } from "../list-query.js";

interface SortFieldProps {
  readonly sort: BookSort;
  readonly onSortChange: (sort: BookSort) => void;
}

/** Sélecteur de tri partagé par la barre de contrôle et la feuille mobile. */
export function SortField({ sort, onSortChange }: SortFieldProps) {
  return (
    <label className="sort-field" htmlFor="sort-select">
      <span className="sort-field__label">Trier</span>
      <select
        className="sort-select"
        id="sort-select"
        name="sort"
        aria-label="Trier les livres"
        value={sort}
        onChange={(event) => onSortChange(event.target.value as BookSort)}
      >
        {SORT_GROUPS.map((group) => (
          <optgroup label={group} key={group}>
            {BOOK_SORTS.filter((option) => option.group === group).map((option) => (
              <option value={option.key} key={option.key}>
                {option.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
