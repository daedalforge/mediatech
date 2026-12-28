import { useEffect, useState } from "react";
import {
  countBooksInLocation,
  countUnlocatedBooks,
  locationPath,
} from "../../domain/locations.js";
import type { Book, Location } from "../../domain/types.js";
import { quote, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { LocationRadioTree } from "./LocationRadioTree.js";
import { Modal } from "./Modal.js";

interface MoveBookDialogProps {
  readonly open: boolean;
  readonly book: Book | null;
  readonly libraryName: string;
  readonly locations: readonly Location[];
  readonly books: readonly Book[];
  readonly onClose: () => void;
  readonly onMove: (bookId: string, locationId: string | null) => Promise<void>;
}

export function MoveBookDialog({
  open,
  book,
  libraryName,
  locations,
  books,
  onClose,
  onMove,
}: MoveBookDialogProps) {
  const [selected, setSelected] = useState("unlocated");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !book) return;
    setSelected(book.locationId ?? "unlocated");
    setBusy(false);
    setError("");
  }, [open, book?.id, book?.locationId]);

  if (!book) return null;

  const currentLabel = book.locationId
    ? (locationPath(locations, book.locationId) ?? "Non rangé")
    : "Non rangé";
  const fullCurrentLabel = libraryName === "" ? currentLabel : `${libraryName} › ${currentLabel}`;
  const counts = new Map<string, number>();
  counts.set("unlocated", countUnlocatedBooks(books));
  for (const location of locations) {
    counts.set(location.id, countBooksInLocation(books, locations, location.id));
  }
  const currentValue = book.locationId ?? "unlocated";
  const changed = selected !== currentValue;
  const moving = book.locationId !== null;

  async function handleConfirm(): Promise<void> {
    if (!book || !changed || busy) return;
    setBusy(true);
    setError("");
    try {
      await onMove(book.id, selected === "unlocated" ? null : selected);
      onClose();
    } catch (cause) {
      setError(toErrorMessage(cause, "Le déplacement a échoué."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      className="dialog dialog--move"
      labelledBy="move-book-heading"
      onClose={onClose}
      dismissible={false}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="move-book-heading">
          {moving ? `Déplacer ${quote(book.title)}` : `Ranger ${quote(book.title)}`}
        </h2>
        <button
          className="icon-btn dialog__close"
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          disabled={busy}
        >
          <Icon name="i-x" />
        </button>
      </div>
      <p className="dialog__text">
        Emplacement actuel : <strong>{fullCurrentLabel}</strong>. Choisissez un bâtiment, une salle ou une étagère.
        Plus le choix est précis, plus le livre sera facile à retrouver.
      </p>
      <LocationRadioTree
        name="move-location"
        legend="Nouvel emplacement"
        locations={locations}
        value={selected}
        onValueChange={setSelected}
        unlocatedLabel="Non rangé"
        counts={counts}
      />
      {error ? <p className="panel__alert" role="alert">{error}</p> : null}
      <div className="form-actions">
        <button className="btn btn--quiet" type="button" onClick={onClose} disabled={busy}>
          Annuler
        </button>
        <button
          className="btn btn--primary"
          type="button"
          onClick={() => void handleConfirm()}
          disabled={!changed || busy}
          aria-busy={busy}
        >
          {busy ? "En cours…" : moving ? "Déplacer" : "Ranger le livre"}
        </button>
      </div>
      <p className="location-form__hint">
        Les emplacements se gèrent depuis « Gérer les emplacements ».
      </p>
    </Modal>
  );
}
