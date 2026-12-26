import type { Library } from "../../domain/types.js";
import { Icon } from "../icons.js";

interface LibraryBarProps {
  readonly libraries: readonly Library[];
  readonly activeLibrary: Library;
  readonly onSelect: (libraryId: string) => void;
  readonly onCreate: () => void;
  readonly onRename: (library: Library) => void;
  readonly onDelete: (library: Library) => void;
}

export function LibraryBar({
  libraries,
  activeLibrary,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: LibraryBarProps) {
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
          {libraries.map((library) => (
            <option key={library.id} value={library.id}>
              {library.name}
            </option>
          ))}
        </select>
      </div>
      <div className="library-bar__actions">
        <button className="btn btn--quiet btn--small" type="button" onClick={onCreate}>
          <Icon name="i-plus" />
          <span>Nouvelle bibliothèque</span>
        </button>
        <button
          className="btn btn--quiet btn--small"
          type="button"
          onClick={() => onRename(activeLibrary)}
        >
          <Icon name="i-pencil" />
          <span>Renommer</span>
        </button>
        <button
          className="btn btn--quiet btn--small library-bar__danger"
          type="button"
          onClick={() => onDelete(activeLibrary)}
        >
          <Icon name="i-trash" />
          <span>Supprimer</span>
        </button>
      </div>
    </div>
  );
}
