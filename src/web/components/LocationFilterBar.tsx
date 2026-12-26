import { Icon } from "../icons.js";

export type BookSort = "recent" | "location";

interface LocationFilterBarProps {
  readonly filterKind: "all" | "unlocated" | "location";
  readonly filterLabel: string;
  readonly unlocatedCount: number;
  readonly sort: BookSort;
  readonly onOpenFilter: () => void;
  readonly onClearFilter: () => void;
  readonly onShowUnlocated: () => void;
  readonly onSortChange: (sort: BookSort) => void;
}

export function LocationFilterBar({
  filterKind,
  filterLabel,
  unlocatedCount,
  sort,
  onOpenFilter,
  onClearFilter,
  onShowUnlocated,
  onSortChange,
}: LocationFilterBarProps) {
  return (
    <div className="location-bar" role="group" aria-label="Filtrer et trier par emplacement">
      <div className="location-bar__left">
        <button
          className="btn btn--secondary btn--small location-bar__filter"
          type="button"
          onClick={onOpenFilter}
          aria-haspopup="dialog"
        >
          <Icon name="i-pin" />
          <span>{filterLabel}</span>
        </button>
        {filterKind !== "all" ? (
          <button
            className="icon-btn location-bar__clear"
            type="button"
            onClick={onClearFilter}
            aria-label="Effacer le filtre d’emplacement"
          >
            <Icon name="i-x" />
          </button>
        ) : null}
        <button
          className={filterKind === "unlocated" ? "btn btn--quiet btn--small location-bar__unlocated is-active" : "btn btn--quiet btn--small location-bar__unlocated"}
          type="button"
          onClick={onShowUnlocated}
          aria-pressed={filterKind === "unlocated"}
        >
          Non rangés <span className="location-bar__count">{unlocatedCount}</span>
        </button>
      </div>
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
          <option value="recent">Ajout récent</option>
          <option value="location">Emplacement</option>
        </select>
      </label>
    </div>
  );
}
