import {
  type BookSort,
  type BookView,
} from "../list-query.js";
import { Icon } from "../icons.js";
import { SortField } from "./SortField.js";
import { ViewSwitch } from "./ViewSwitch.js";

interface ListControlsProps {
  readonly filterKind: "all" | "unlocated" | "location";
  readonly filterLabel: string;
  readonly unlocatedCount: number;
  readonly sort: BookSort;
  readonly view: BookView;
  readonly activeFilterCount: number;
  readonly onOpenLocationFilter: () => void;
  readonly onClearLocationFilter: () => void;
  readonly onShowUnlocated: () => void;
  readonly onSortChange: (sort: BookSort) => void;
  readonly onViewChange: (view: BookView) => void;
  readonly onOpenFilters: () => void;
}

export function ListControls({
  filterKind,
  filterLabel,
  unlocatedCount,
  sort,
  view,
  activeFilterCount,
  onOpenLocationFilter,
  onClearLocationFilter,
  onShowUnlocated,
  onSortChange,
  onViewChange,
  onOpenFilters,
}: ListControlsProps) {
  return (
    <div className="location-bar list-controls" role="group" aria-label="Filtrer, trier et afficher les livres">
      <div className="location-bar__left">
        <button
          className="btn btn--secondary btn--small location-bar__filter"
          type="button"
          onClick={onOpenLocationFilter}
          aria-haspopup="dialog"
        >
          <Icon name="i-pin" />
          <span>{filterLabel}</span>
        </button>
        {filterKind !== "all" ? (
          <button
            className="icon-btn location-bar__clear"
            type="button"
            onClick={onClearLocationFilter}
            aria-label="Effacer le filtre d’emplacement"
          >
            <Icon name="i-x" />
          </button>
        ) : null}
        <button
          className={
            filterKind === "unlocated"
              ? "btn btn--quiet btn--small location-bar__unlocated is-active"
              : "btn btn--quiet btn--small location-bar__unlocated"
          }
          type="button"
          onClick={onShowUnlocated}
          aria-pressed={filterKind === "unlocated"}
        >
          Non rangés <span className="location-bar__count">{unlocatedCount}</span>
        </button>
      </div>

      <div className="list-controls__tools">
        <button
          className="btn btn--secondary btn--small filter-toggle"
          id="filter-toggle"
          type="button"
          onClick={onOpenFilters}
          aria-haspopup="dialog"
          aria-label={
            activeFilterCount > 0
              ? `Filtres, ${activeFilterCount} ${activeFilterCount > 1 ? "actifs" : "actif"}`
              : "Filtres"
          }
        >
          <Icon name="i-filter" />
          <span aria-hidden="true">Filtres</span>
          {activeFilterCount > 0 ? (
            <span className="filter-toggle__badge" aria-hidden="true">
              {activeFilterCount}
            </span>
          ) : null}
        </button>

        <SortField sort={sort} onSortChange={onSortChange} />

        <ViewSwitch view={view} onViewChange={onViewChange} />
      </div>
    </div>
  );
}
