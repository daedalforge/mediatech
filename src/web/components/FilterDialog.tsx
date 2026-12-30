import type { LocationFilter } from "../../domain/locations.js";
import type { Book, Library, Location } from "../../domain/types.js";
import type { FilterKey } from "../filters.js";
import type {
  BookSort,
  BookView,
  FacetSelection,
  InfoFilter,
  LoanFilter,
  RatingFilter,
} from "../list-query.js";
import { plural } from "../format.js";
import { Icon } from "../icons.js";
import { FacetFilters } from "./FacetFilters.js";
import { LocationFacet } from "./LocationFacet.js";
import { Modal } from "./Modal.js";
import { SortField } from "./SortField.js";
import { ViewSwitch } from "./ViewSwitch.js";

interface FilterDialogProps {
  readonly open: boolean;
  readonly sheet?: boolean;
  readonly status: FilterKey;
  readonly statusCounts: Readonly<Record<FilterKey, number>>;
  readonly onStatusChange: (filter: FilterKey) => void;
  readonly libraries: readonly Library[];
  readonly locations: readonly Location[];
  readonly locationScopeBooks: readonly Book[];
  readonly locationFilter: LocationFilter;
  readonly onLocationChange: (filter: LocationFilter) => void;
  readonly facets: FacetSelection;
  readonly tagOptions: readonly string[];
  readonly tagCounts: Readonly<Record<string, number>>;
  readonly ratingCounts: Readonly<Record<RatingFilter, number>>;
  readonly infoFilter: InfoFilter;
  readonly infoCounts: Readonly<Record<InfoFilter, number>>;
  readonly loanFilter: LoanFilter;
  readonly loanCounts: Readonly<Record<LoanFilter, number>>;
  readonly sort?: BookSort;
  readonly onSortChange?: (sort: BookSort) => void;
  readonly view?: BookView;
  readonly onViewChange?: (view: BookView) => void;
  readonly visibleCount: number;
  readonly canClearFilters: boolean;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
  readonly onInfoChange: (filter: InfoFilter) => void;
  readonly onLoanChange: (filter: LoanFilter) => void;
  readonly onClearFilters: () => void;
  readonly onClose: () => void;
}

/**
 * Panneau de filtres unifié (tiroir latéral sur desktop, feuille sur mobile) :
 * tri, affichage, statut, emplacement, tags, note, informations manquantes et prêt.
 */
export function FilterDialog({
  open,
  sheet = false,
  status,
  statusCounts,
  onStatusChange,
  libraries,
  locations,
  locationScopeBooks,
  locationFilter,
  onLocationChange,
  facets,
  tagOptions,
  tagCounts,
  ratingCounts,
  infoFilter,
  infoCounts,
  loanFilter,
  loanCounts,
  sort,
  onSortChange,
  view,
  onViewChange,
  visibleCount,
  canClearFilters,
  onTagChange,
  onRatingChange,
  onInfoChange,
  onLoanChange,
  onClearFilters,
  onClose,
}: FilterDialogProps) {
  return (
    <Modal
      open={open}
      className={`dialog dialog--list-filters${sheet ? " dialog--mobile-sheet" : " dialog--drawer-right"}`}
      labelledBy="list-filter-heading"
      onClose={onClose}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="list-filter-heading">Filtres et tri</h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer les filtres">
          <Icon name="i-x" />
        </button>
      </div>

      {sort !== undefined && onSortChange !== undefined ? (
        <div className="filter-drawer__display">
          <SortField sort={sort} onSortChange={onSortChange} />
          {sheet && view !== undefined && onViewChange !== undefined ? (
            <ViewSwitch view={view} onViewChange={onViewChange} />
          ) : null}
        </div>
      ) : null}

      <FacetFilters
        status={status}
        statusCounts={statusCounts}
        onStatusChange={onStatusChange}
        locationFilters={
          <LocationFacet
            libraries={libraries}
            locations={locations}
            books={locationScopeBooks}
            filter={locationFilter}
            onChange={onLocationChange}
          />
        }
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

      <div className="form-actions list-filter-dialog__actions">
        <button
          className="btn btn--quiet"
          type="button"
          onClick={onClearFilters}
          disabled={!canClearFilters}
        >
          Effacer les filtres
        </button>
        <button className="btn btn--primary" type="button" onClick={onClose}>
          {visibleCount === 0 ? "Voir les résultats" : `Voir ${plural(visibleCount, "livre", "livres")}`}
        </button>
      </div>
    </Modal>
  );
}
