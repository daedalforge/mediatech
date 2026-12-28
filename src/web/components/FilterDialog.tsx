import type { LocationFilter } from "../../domain/locations.js";
import type { Book, Library, Location } from "../../domain/types.js";
import type { FilterKey } from "../filters.js";
import type {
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

interface FilterDialogProps {
  readonly open: boolean;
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
  readonly visibleCount: number;
  readonly canClearFilters: boolean;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
  readonly onInfoChange: (filter: InfoFilter) => void;
  readonly onLoanChange: (filter: LoanFilter) => void;
  readonly onClearFilters: () => void;
  readonly onClose: () => void;
}

export function FilterDialog({
  open,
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
      className="dialog dialog--list-filters"
      labelledBy="list-filter-heading"
      onClose={onClose}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="list-filter-heading">Filtres</h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer les filtres">
          <Icon name="i-x" />
        </button>
      </div>
      <p className="dialog__text">
        Affinez la liste par statut, emplacement, tag (types compris), note, information ou prêt.
        Les groupes se cumulent ; dans un même groupe, les choix s’additionnent. Le filtre de
        prêt choisit un seul état à la fois ; le filtre d’informations rassemble les livres
        auxquels il manque au moins une information.
      </p>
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
