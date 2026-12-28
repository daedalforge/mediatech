import type { LocationFilter } from "../../domain/locations.js";
import type { Book, Library, Location } from "../../domain/types.js";
import type { FilterKey } from "../filters.js";
import { plural } from "../format.js";
import type {
  BookSort,
  BookView,
  FacetSelection,
  InfoFilter,
  LoanFilter,
  RatingFilter,
} from "../list-query.js";
import { Icon } from "../icons.js";
import { FacetFilters } from "./FacetFilters.js";
import { LocationSelect } from "./LocationSelect.js";
import { Modal } from "./Modal.js";
import { SearchBox } from "./SearchBox.js";
import { SortField } from "./SortField.js";
import { ViewSwitch } from "./ViewSwitch.js";

interface MobileControlsDialogProps {
  readonly open: boolean;
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly status: FilterKey;
  readonly statusCounts: Readonly<Record<FilterKey, number>>;
  readonly onStatusChange: (filter: FilterKey) => void;
  readonly facets: FacetSelection;
  readonly tagOptions: readonly string[];
  readonly tagCounts: Readonly<Record<string, number>>;
  readonly ratingCounts: Readonly<Record<RatingFilter, number>>;
  readonly infoFilter: InfoFilter;
  readonly infoCounts: Readonly<Record<InfoFilter, number>>;
  readonly loanFilter: LoanFilter;
  readonly loanCounts: Readonly<Record<LoanFilter, number>>;
  readonly libraries: readonly Library[];
  readonly locations: readonly Location[];
  readonly locationScopeBooks: readonly Book[];
  readonly locationFilter: LocationFilter;
  readonly onLocationChange: (filter: LocationFilter) => void;
  readonly sort: BookSort;
  readonly onSortChange: (sort: BookSort) => void;
  readonly view: BookView;
  readonly onViewChange: (view: BookView) => void;
  readonly visibleCount: number;
  readonly canClearFilters: boolean;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
  readonly onInfoChange: (filter: InfoFilter) => void;
  readonly onLoanChange: (filter: LoanFilter) => void;
  readonly onClearFilters: () => void;
  readonly onClose: () => void;
}

/** Feuille mobile unique : recherche, filtres, emplacement, tri et vue. */
export function MobileControlsDialog({
  open,
  query,
  onQueryChange,
  status,
  statusCounts,
  onStatusChange,
  facets,
  tagOptions,
  tagCounts,
  ratingCounts,
  infoFilter,
  infoCounts,
  loanFilter,
  loanCounts,
  libraries,
  locations,
  locationScopeBooks,
  locationFilter,
  onLocationChange,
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
}: MobileControlsDialogProps) {
  return (
    <Modal
      open={open}
      className="dialog dialog--mobile-sheet dialog--mobile-controls"
      labelledBy="mobile-controls-title"
      onClose={onClose}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="mobile-controls-title">
          Rechercher et filtrer
        </h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>
      <SearchBox
        inputId="mobile-search-input"
        formLabel="Rechercher dans vos livres"
        label="Rechercher dans tous les livres : titre, auteur, ISBN, tags, description, type, bibliothèque, emplacement ou personne du prêt en cours"
        placeholder="Titre, auteur, ISBN, tag…"
        value={query}
        onChange={onQueryChange}
        ariaControls="library-panel"
        className="search--mobile"
      />
      <div className="mobile-controls__section">
        <FacetFilters
          status={status}
          statusCounts={statusCounts}
          onStatusChange={onStatusChange}
          locationFilters={
            <div className="facet mobile-controls__location-filter">
              <LocationSelect
                libraries={libraries}
                locations={locations}
                books={locationScopeBooks}
                filter={locationFilter}
                onChange={onLocationChange}
              />
            </div>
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
      </div>
      <div className="mobile-controls__section mobile-controls__display">
        <SortField sort={sort} onSortChange={onSortChange} />
        <ViewSwitch view={view} onViewChange={onViewChange} />
      </div>
      <div className="form-actions mobile-controls__actions">
        <button
          className="btn btn--quiet"
          type="button"
          onClick={onClearFilters}
          disabled={!canClearFilters}
        >
          Effacer les filtres
        </button>
        <button className="btn btn--primary" type="button" onClick={onClose}>
          {visibleCount === 0
            ? "Voir les résultats"
            : `Voir ${plural(visibleCount, "livre", "livres")}`}
        </button>
      </div>
    </Modal>
  );
}
