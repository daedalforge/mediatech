import type {
  FacetSelection,
  RatingFilter,
} from "../list-query.js";
import { plural } from "../format.js";
import { Icon } from "../icons.js";
import { FacetFilters } from "./FacetFilters.js";
import { Modal } from "./Modal.js";

interface FilterDialogProps {
  readonly open: boolean;
  readonly facets: FacetSelection;
  readonly tagOptions: readonly string[];
  readonly tagCounts: Readonly<Record<string, number>>;
  readonly ratingCounts: Readonly<Record<RatingFilter, number>>;
  readonly visibleCount: number;
  readonly canClearFilters: boolean;
  readonly onTagChange: (tag: string, checked: boolean) => void;
  readonly onRatingChange: (rating: RatingFilter) => void;
  readonly onClearFilters: () => void;
  readonly onClose: () => void;
}

export function FilterDialog({
  open,
  facets,
  tagOptions,
  tagCounts,
  ratingCounts,
  visibleCount,
  canClearFilters,
  onTagChange,
  onRatingChange,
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
        Affinez la liste par tag (types compris) ou par note. Les groupes se cumulent ; dans un même groupe, les choix s’additionnent.
      </p>
      <FacetFilters
        facets={facets}
        tagOptions={tagOptions}
        tagCounts={tagCounts}
        ratingCounts={ratingCounts}
        onTagChange={onTagChange}
        onRatingChange={onRatingChange}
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
