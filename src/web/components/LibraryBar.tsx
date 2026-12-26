import type { LibrarySummary } from "../../shared/api.js";
import { Icon } from "../icons.js";

interface LibraryBarProps {
  readonly libraries: readonly LibrarySummary[];
  readonly activeLibrary: LibrarySummary;
  readonly onSelect: (libraryId: string) => void;
  readonly onCreate: () => void;
  readonly onRename: (library: LibrarySummary) => void;
  readonly onDelete: (library: LibrarySummary) => void;
  readonly onShare: (library: LibrarySummary) => void;
  readonly onSetDefault: (library: LibrarySummary) => void;
}

function optionLabel(library: LibrarySummary): string {
  if (library.role === "member") {
    return `${library.name} (${library.ownerName}${library.isDefault ? ", par défaut" : ""})`;
  }
  return library.isDefault ? `${library.name} (par défaut)` : library.name;
}

export function LibraryBar({
  libraries,
  activeLibrary,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onShare,
  onSetDefault,
}: LibraryBarProps) {
  const owned = libraries.filter((library) => library.role === "owner");
  const shared = libraries.filter((library) => library.role === "member");
  return (
    <div className="library-bar" role="group" aria-label="Mes bibliothèques">
      <div className="library-picker">
        <label className="library-picker__label" htmlFor="library-select">Bibliothèque</label>
        <select
          className="library-select"
          id="library-select"
          name="library"
          value={activeLibrary.id}
          onChange={(event) => onSelect(event.target.value)}
        >
          {owned.length > 0 ? (
            <optgroup label="Mes bibliothèques">
              {owned.map((library) => (
                <option key={library.id} value={library.id}>
                  {optionLabel(library)}
                </option>
              ))}
            </optgroup>
          ) : null}
          {shared.length > 0 ? (
            <optgroup label="Partagées avec moi">
              {shared.map((library) => (
                <option key={library.id} value={library.id}>
                  {optionLabel(library)}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </div>
      <div className="library-bar__actions">
        {activeLibrary.isDefault ? (
          <span className="library-default-badge">
            <Icon name="i-star" />
            <span>Par défaut</span>
          </span>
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
        <button className="btn btn--quiet btn--small" type="button" onClick={onCreate}>
          <Icon name="i-plus" />
          <span>Nouvelle bibliothèque</span>
        </button>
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
              className="btn btn--quiet btn--small library-bar__danger"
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
    </div>
  );
}
