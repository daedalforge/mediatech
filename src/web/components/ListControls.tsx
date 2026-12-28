import {
  type BookSort,
  type BookView,
} from "../list-query.js";
import { Icon } from "../icons.js";
import { SortField } from "./SortField.js";
import { ViewSwitch } from "./ViewSwitch.js";

interface ListControlsProps {
  readonly sort: BookSort;
  readonly view: BookView;
  readonly activeFilterCount: number;
  readonly onSortChange: (sort: BookSort) => void;
  readonly onViewChange: (view: BookView) => void;
  readonly onOpenFilters: () => void;
}

export function ListControls({
  sort,
  view,
  activeFilterCount,
  onSortChange,
  onViewChange,
  onOpenFilters,
}: ListControlsProps) {
  return (
    <div className="location-bar list-controls" role="group" aria-label="Filtrer, trier et afficher les livres">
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
