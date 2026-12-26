import { useEffect, useState } from "react";
import {
  countBooksInLocation,
  countUnlocatedBooks,
  matchesLocationFilter,
  type LocationFilter,
} from "../../domain/locations.js";
import type { Book, Location } from "../../domain/types.js";
import { plural } from "../format.js";
import { Icon } from "../icons.js";
import { LocationRadioTree } from "./LocationRadioTree.js";
import { Modal } from "./Modal.js";

interface LocationFilterDialogProps {
  readonly open: boolean;
  readonly locations: readonly Location[];
  readonly books: readonly Book[];
  readonly filter: LocationFilter;
  readonly onApply: (filter: LocationFilter) => void;
  readonly onClose: () => void;
  readonly onManage: () => void;
}

function filterValue(filter: LocationFilter): string {
  if (filter.kind === "all") return "all";
  if (filter.kind === "unlocated") return "unlocated";
  return filter.locationId;
}

function valueFilter(value: string): LocationFilter {
  if (value === "all") return { kind: "all" };
  if (value === "unlocated") return { kind: "unlocated" };
  return { kind: "location", locationId: value };
}

export function LocationFilterDialog({
  open,
  locations,
  books,
  filter,
  onApply,
  onClose,
  onManage,
}: LocationFilterDialogProps) {
  const [selected, setSelected] = useState(() => filterValue(filter));

  useEffect(() => {
    if (open) setSelected(filterValue(filter));
  }, [open, filter]);

  const counts = new Map<string, number>();
  counts.set("all", books.length);
  counts.set("unlocated", countUnlocatedBooks(books));
  for (const location of locations) {
    counts.set(location.id, countBooksInLocation(books, locations, location.id));
  }
  const current = valueFilter(selected);
  const visibleCount = books.filter((book) =>
    matchesLocationFilter(book, locations, current),
  ).length;

  return (
    <Modal open={open} className="dialog dialog--location-filter" labelledBy="location-filter-heading" onClose={onClose}>
      <div className="dialog__head">
        <h2 className="dialog__title" id="location-filter-heading">Filtrer par emplacement</h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>
      <p className="dialog__text">
        Sélectionnez un bâtiment, une salle ou une étagère. Les livres rangés dans ses sous-niveaux sont inclus.
      </p>
      <LocationRadioTree
        name="location-filter"
        legend="Emplacement"
        locations={locations}
        value={selected}
        onValueChange={setSelected}
        includeAll
        unlocatedLabel="Non rangés"
        counts={counts}
      />
      <div className="form-actions location-dialog__actions">
        <button className="btn btn--quiet" type="button" onClick={onManage}>
          Gérer les emplacements
        </button>
        <button
          className="btn btn--primary"
          type="button"
          onClick={() => onApply(valueFilter(selected))}
        >
          {visibleCount === 0
            ? "Voir les résultats"
            : `Voir ${plural(visibleCount, "livre", "livres")}`}
        </button>
      </div>
    </Modal>
  );
}
