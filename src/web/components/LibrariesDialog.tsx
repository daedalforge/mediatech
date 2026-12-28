import type { LibrarySummary } from "../../shared/api.js";
import { Icon } from "../icons.js";
import { libraryDisplayName } from "../library-labels.js";
import { Modal } from "./Modal.js";

interface LibrariesDialogProps {
  readonly open: boolean;
  readonly libraries: readonly LibrarySummary[];
  /** Présente le dialogue en feuille basse sur mobile. */
  readonly sheet: boolean;
  readonly onCreate: () => void;
  readonly onRename: (library: LibrarySummary) => void;
  readonly onDelete: (library: LibrarySummary) => void;
  readonly onShare: (library: LibrarySummary) => void;
  readonly onSetDefault: (library: LibrarySummary) => void;
  readonly onClose: () => void;
}

function libraryDetail(library: LibrarySummary): string {
  if (library.role === "member") return `Partagée par ${library.ownerName}`;
  return "";
}

function libraryActionLabel(library: LibrarySummary): string {
  return libraryDisplayName(library);
}

function LibraryRow({
  library,
  onRename,
  onDelete,
  onShare,
  onSetDefault,
}: {
  readonly library: LibrarySummary;
  readonly onRename: (library: LibrarySummary) => void;
  readonly onDelete: (library: LibrarySummary) => void;
  readonly onShare: (library: LibrarySummary) => void;
  readonly onSetDefault: (library: LibrarySummary) => void;
}) {
  const detail = libraryDetail(library);
  const owner = library.role === "owner";
  const actionLabel = libraryActionLabel(library);
  return (
    <li className="library-card">
      <div className="library-card__head">
        <span className="library-card__name">{library.name}</span>
        {detail ? <span className="library-card__detail">{detail}</span> : null}
      </div>
      <div className="library-card__actions">
        {library.isDefault ? (
          <span className="library-card__default">
            <Icon name="i-star" />
            <span>Par défaut</span>
          </span>
        ) : (
          <button
            className="btn btn--quiet btn--small"
            type="button"
            onClick={() => onSetDefault(library)}
            aria-label={`Définir par défaut : ${actionLabel}`}
          >
            <Icon name="i-star" />
            <span>Définir par défaut</span>
          </button>
        )}
        {owner ? (
          <>
            <button
              className="btn btn--quiet btn--small"
              type="button"
              onClick={() => onRename(library)}
              aria-label={`Renommer ${actionLabel}`}
            >
              <Icon name="i-pencil" />
              <span>Renommer</span>
            </button>
            <button
              className="btn btn--quiet btn--small"
              type="button"
              onClick={() => onShare(library)}
              aria-label={`Partager ${actionLabel}`}
            >
              <Icon name="i-users" />
              <span>Partager</span>
            </button>
            <button
              className="btn btn--quiet btn--small library-card__danger"
              type="button"
              onClick={() => onDelete(library)}
              aria-label={`Supprimer ${actionLabel}`}
            >
              <Icon name="i-trash" />
              <span>Supprimer</span>
            </button>
          </>
        ) : (
          <button
            className="btn btn--quiet btn--small"
            type="button"
            onClick={() => onShare(library)}
            aria-label={`Membres de ${actionLabel}`}
          >
            <Icon name="i-users" />
            <span>Membres</span>
          </button>
        )}
      </div>
    </li>
  );
}

/** Gestion des bibliothèques : créer, renommer, partager, supprimer et choisir la bibliothèque proposée à l’ajout. */
export function LibrariesDialog({
  open,
  libraries,
  sheet,
  onCreate,
  onRename,
  onDelete,
  onShare,
  onSetDefault,
  onClose,
}: LibrariesDialogProps) {
  const owned = libraries.filter((library) => library.role === "owner");
  const shared = libraries.filter((library) => library.role === "member");

  return (
    <Modal
      open={open}
      className={`dialog dialog--libraries${sheet ? " dialog--mobile-sheet dialog--mobile-libraries" : ""}`}
      labelledBy="libraries-dialog-title"
      onClose={onClose}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="libraries-dialog-title">
          Bibliothèques
        </h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>

      {libraries.length === 0 ? (
        <p className="dialog__text">Aucune bibliothèque pour l’instant.</p>
      ) : (
        <>
          {owned.length > 0 ? (
            <section className="libraries-group" aria-labelledby="libraries-owned-title">
              <h3 className="libraries-group__title" id="libraries-owned-title">
                Mes bibliothèques
              </h3>
              <ul className="libraries-list" role="list">
                {owned.map((library) => (
                  <LibraryRow
                    key={library.id}
                    library={library}
                    onRename={onRename}
                    onDelete={onDelete}
                    onShare={onShare}
                    onSetDefault={onSetDefault}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {shared.length > 0 ? (
            <section className="libraries-group" aria-labelledby="libraries-shared-title">
              <h3 className="libraries-group__title" id="libraries-shared-title">
                Partagées avec moi
              </h3>
              <ul className="libraries-list" role="list">
                {shared.map((library) => (
                  <LibraryRow
                    key={library.id}
                    library={library}
                    onRename={onRename}
                    onDelete={onDelete}
                    onShare={onShare}
                    onSetDefault={onSetDefault}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <button
        className="btn btn--secondary libraries-dialog__create"
        type="button"
        onClick={onCreate}
      >
        <Icon name="i-plus" />
        <span>Nouvelle bibliothèque</span>
      </button>
    </Modal>
  );
}
