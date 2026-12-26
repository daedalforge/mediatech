import type { LibrarySummary } from "../../shared/api.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";

interface MobileLibrariesDialogProps {
  readonly open: boolean;
  readonly libraries: readonly LibrarySummary[];
  readonly activeLibrary: LibrarySummary | null;
  readonly onSelect: (libraryId: string) => void;
  readonly onCreate: () => void;
  readonly onRename: (library: LibrarySummary) => void;
  readonly onDelete: (library: LibrarySummary) => void;
  readonly onShare: (library: LibrarySummary) => void;
  readonly onSetDefault: (library: LibrarySummary) => void;
  readonly onClose: () => void;
}

function LibraryRow({
  library,
  active,
  onSelect,
}: {
  readonly library: LibrarySummary;
  readonly active: boolean;
  readonly onSelect: (libraryId: string) => void;
}) {
  const detail =
    library.role === "member"
      ? `Partagée par ${library.ownerName}`
      : library.isDefault
        ? "Par défaut"
        : "";
  return (
    <li>
      <button
        className="mobile-library-option"
        type="button"
        aria-pressed={active}
        onClick={() => onSelect(library.id)}
      >
        <span className="mobile-library-option__text">
          <span className="mobile-library-option__name">{library.name}</span>
          {detail ? <span className="mobile-library-option__detail">{detail}</span> : null}
        </span>
        {active ? <Icon name="i-check-circle" className="icon mobile-library-option__check" /> : null}
      </button>
    </li>
  );
}

/** Feuille mobile de choix et de gestion des bibliothèques. */
export function MobileLibrariesDialog({
  open,
  libraries,
  activeLibrary,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onShare,
  onSetDefault,
  onClose,
}: MobileLibrariesDialogProps) {
  const owned = libraries.filter((library) => library.role === "owner");
  const shared = libraries.filter((library) => library.role === "member");

  return (
    <Modal
      open={open}
      className="dialog dialog--mobile-sheet dialog--mobile-libraries"
      labelledBy="mobile-libraries-title"
      onClose={onClose}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="mobile-libraries-title">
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
            <section className="mobile-library-group" aria-labelledby="mobile-libraries-owned">
              <h3 className="mobile-library-group__title" id="mobile-libraries-owned">
                Mes bibliothèques
              </h3>
              <ul className="mobile-library-list" role="list">
                {owned.map((library) => (
                  <LibraryRow
                    key={library.id}
                    library={library}
                    active={library.id === activeLibrary?.id}
                    onSelect={onSelect}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {shared.length > 0 ? (
            <section className="mobile-library-group" aria-labelledby="mobile-libraries-shared">
              <h3 className="mobile-library-group__title" id="mobile-libraries-shared">
                Partagées avec moi
              </h3>
              <ul className="mobile-library-list" role="list">
                {shared.map((library) => (
                  <LibraryRow
                    key={library.id}
                    library={library}
                    active={library.id === activeLibrary?.id}
                    onSelect={onSelect}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <button className="mobile-sheet-action mobile-sheet-action--create" type="button" onClick={onCreate}>
        <Icon name="i-plus" />
        <span>Nouvelle bibliothèque</span>
      </button>

      {activeLibrary ? (
        <section className="mobile-library-manage" aria-labelledby="mobile-library-manage-title">
          <h3 className="mobile-library-group__title" id="mobile-library-manage-title">
            Gérer « {activeLibrary.name} »
          </h3>
          <div className="mobile-sheet-actions">
            {activeLibrary.isDefault ? (
              <p className="mobile-library-default">
                <Icon name="i-star" />
                <span>Bibliothèque par défaut</span>
              </p>
            ) : (
              <button
                className="btn btn--quiet btn--small"
                type="button"
                onClick={() => onSetDefault(activeLibrary)}
              >
                <Icon name="i-star" />
                <span>Définir par défaut</span>
              </button>
            )}
            {activeLibrary.role === "owner" ? (
              <>
                <button
                  className="btn btn--quiet btn--small"
                  type="button"
                  onClick={() => onRename(activeLibrary)}
                >
                  <Icon name="i-pencil" />
                  <span>Renommer</span>
                </button>
                <button
                  className="btn btn--quiet btn--small"
                  type="button"
                  onClick={() => onShare(activeLibrary)}
                >
                  <Icon name="i-users" />
                  <span>Partager</span>
                </button>
                <button
                  className="btn btn--quiet btn--small mobile-library-delete"
                  type="button"
                  onClick={() => onDelete(activeLibrary)}
                >
                  <Icon name="i-trash" />
                  <span>Supprimer</span>
                </button>
              </>
            ) : (
              <button
                className="btn btn--quiet btn--small"
                type="button"
                onClick={() => onShare(activeLibrary)}
              >
                <Icon name="i-users" />
                <span>Membres</span>
              </button>
            )}
          </div>
        </section>
      ) : null}
    </Modal>
  );
}
