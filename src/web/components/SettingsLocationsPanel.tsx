import { useState, type FormEvent } from "react";
import {
  buildLocationTree,
  countBooksInLibrary,
  countBooksInLocation,
  countUnlocatedBooks,
  locationLevelForParent,
  type LocationNode,
} from "../../domain/locations.js";
import type { Book, Library, Location, LocationLevel } from "../../domain/types.js";
import { plural, quote, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";

interface SettingsLocationsPanelProps {
  readonly libraries: readonly Library[];
  readonly locations: readonly Location[];
  readonly books: readonly Book[];
  readonly onCreateLocation: (
    libraryId: string,
    parentId: string | null,
    level: LocationLevel,
    name: string,
  ) => Promise<void>;
  readonly onRenameLocation: (location: Location, name: string) => Promise<void>;
  readonly onDeleteLocation: (location: Location) => Promise<void>;
  readonly onShowUnlocated: () => void;
}

interface AddState {
  readonly libraryId: string;
  readonly parentId: string | null;
  readonly level: LocationLevel;
}

/** Gestion fine inline des emplacements (Bâtiment › Salle › Étagère) dans Réglages. */
export function SettingsLocationsPanel({
  libraries,
  locations,
  books,
  onCreateLocation,
  onRenameLocation,
  onDeleteLocation,
  onShowUnlocated,
}: SettingsLocationsPanelProps) {
  const [adding, setAdding] = useState<AddState | null>(null);
  const [newName, setNewName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const unlocatedCount = countUnlocatedBooks(books);

  function resetInline(): void {
    setAdding(null);
    setNewName("");
    setRenamingId(null);
    setRenameValue("");
    setDeletingId(null);
    setError("");
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!adding || busy) return;
    const trimmed = newName.trim();
    if (trimmed === "") {
      setError("Le nom de l’emplacement est obligatoire.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onCreateLocation(adding.libraryId, adding.parentId, adding.level, trimmed);
      resetInline();
    } catch (err) {
      setError(toErrorMessage(err, "Impossible de créer l’emplacement."));
    } finally {
      setBusy(false);
    }
  }

  async function handleRename(event: FormEvent<HTMLFormElement>, location: Location): Promise<void> {
    event.preventDefault();
    if (busy) return;
    const trimmed = renameValue.trim();
    if (trimmed === "") {
      setError("Le nom est obligatoire.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onRenameLocation(location, trimmed);
      resetInline();
    } catch (err) {
      setError(toErrorMessage(err, "Impossible de renommer l’emplacement."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(location: Location): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onDeleteLocation(location);
      resetInline();
    } catch (err) {
      setError(toErrorMessage(err, "Impossible de supprimer l’emplacement."));
    } finally {
      setBusy(false);
    }
  }

  function renderNode(node: LocationNode, libraryName: string) {
    const count = countBooksInLocation(books, locations, node.id);
    const fullLabel = `${libraryName} › ${node.pathLabel}`;
    const childLevel = locationLevelForParent(node);
    const childLabel = childLevel === "room" ? "+ Salle" : "+ Étagère";
    const isRenaming = renamingId === node.id;
    const isDeleting = deletingId === node.id;
    const isAddingChild = adding !== null && adding.parentId === node.id;

    return (
      <li className={`location-node location-node--${node.level}`} key={node.id}>
        <div className="location-row">
          <div className="location-row__main">
            <span className="location-row__name">{node.name}</span>
            <span className="location-row__count">{count}</span>
          </div>
          <div className="location-row__actions">
            {childLevel !== null ? (
              <button
                className="btn btn--quiet btn--small"
                type="button"
                disabled={busy}
                aria-label={`Ajouter ${childLevel === "room" ? "une salle" : "une étagère"} dans ${fullLabel}`}
                onClick={() => {
                  resetInline();
                  setAdding({ libraryId: node.libraryId, parentId: node.id, level: childLevel });
                }}
              >
                {childLabel}
              </button>
            ) : null}
            <button
              className="icon-btn"
              type="button"
              disabled={busy}
              aria-label={`Renommer ${fullLabel}`}
              onClick={() => {
                resetInline();
                setRenamingId(node.id);
                setRenameValue(node.name);
              }}
            >
              <Icon name="i-pencil" />
            </button>
            <button
              className="icon-btn location-row__delete"
              type="button"
              disabled={busy}
              aria-label={`Supprimer ${fullLabel}`}
              onClick={() => {
                resetInline();
                setDeletingId(node.id);
              }}
            >
              <Icon name="i-trash" />
            </button>
          </div>
        </div>

        {isRenaming ? (
          <form className="settings-inline-row settings-inline-row--sub" onSubmit={(event) => void handleRename(event, node)}>
            <label className="sr-only" htmlFor={`rename-loc-${node.id}`}>
              Nouveau nom pour {node.name}
            </label>
            <input
              className="input"
              id={`rename-loc-${node.id}`}
              value={renameValue}
              maxLength={80}
              disabled={busy}
              autoFocus
              onChange={(event) => setRenameValue(event.target.value)}
            />
            <button className="btn btn--primary btn--small" type="submit" disabled={busy}>
              Enregistrer
            </button>
            <button className="btn btn--quiet btn--small" type="button" onClick={resetInline} disabled={busy}>
              Annuler
            </button>
          </form>
        ) : null}

        {isDeleting ? (
          <div className="confirm-inline" role="alert">
            <p>
              Supprimer {quote(node.name)} ?{" "}
              {count === 0
                ? "Aucun livre n’est rangé ici."
                : `${plural(count, "livre", "livres")} passeront « Non rangés » (jamais supprimés).`}
            </p>
            <div className="settings-panel__actions">
              <button className="btn btn--quiet btn--small" type="button" onClick={resetInline} disabled={busy}>
                Annuler
              </button>
              <button
                className="btn btn--danger btn--small"
                type="button"
                disabled={busy}
                onClick={() => void handleDelete(node)}
              >
                Supprimer
              </button>
            </div>
          </div>
        ) : null}

        {isAddingChild ? (
          <form className="settings-inline-row settings-inline-row--sub" onSubmit={(event) => void handleCreate(event)}>
            <label className="sr-only" htmlFor={`add-loc-${node.id}`}>
              Nom du sous-emplacement
            </label>
            <input
              className="input"
              id={`add-loc-${node.id}`}
              placeholder={childLevel === "room" ? "Ex : Salon, Bureau…" : "Ex : Étagère A…"}
              maxLength={80}
              value={newName}
              disabled={busy}
              autoFocus
              onChange={(event) => setNewName(event.target.value)}
            />
            <button className="btn btn--primary btn--small" type="submit" disabled={busy}>
              Créer
            </button>
            <button className="btn btn--quiet btn--small" type="button" onClick={resetInline} disabled={busy}>
              Annuler
            </button>
          </form>
        ) : null}

        {node.children.length > 0 ? (
          <ul className="location-tree">
            {node.children.map((child) => renderNode(child, libraryName))}
          </ul>
        ) : null}
      </li>
    );
  }

  return (
    <div>
      <div className="settings-panel__head">
        <div>
          <h2 className="settings-panel__title">Emplacements</h2>
          <p className="settings-panel__desc">
            Arborescence Bâtiment › Salle › Étagère par bibliothèque. Supprimer un emplacement ne
            supprime jamais les livres : ils deviennent « Non rangés ».
          </p>
        </div>
        {unlocatedCount > 0 ? (
          <button className="btn btn--secondary btn--small" type="button" onClick={onShowUnlocated}>
            <Icon name="i-pin" />
            <span>Voir {plural(unlocatedCount, "non rangé", "non rangés")} →</span>
          </button>
        ) : null}
      </div>

      {error ? <p className="field__message is-error" role="alert">{error}</p> : null}

      {libraries.length === 0 ? (
        <p className="settings-panel__desc">Aucune bibliothèque pour l’instant.</p>
      ) : (
        <div className="settings-tree-list">
          {libraries.map((library) => {
            const libraryLocations = locations.filter(
              (location) => location.libraryId === library.id,
            );
            const tree = buildLocationTree(libraryLocations);
            const addingBuilding =
              adding !== null && adding.libraryId === library.id && adding.parentId === null;

            return (
              <section className="inline-panel-card settings-tree-lib" key={library.id}>
                <div className="settings-tree-lib__head">
                  <div>
                    <h3 className="settings-tree-lib__name">{library.name}</h3>
                    <span className="field__tag">
                      {plural(countBooksInLibrary(books, library.id), "livre", "livres")}
                    </span>
                  </div>
                  <button
                    className="btn btn--secondary btn--small"
                    type="button"
                    disabled={busy}
                    aria-label={`Ajouter un bâtiment dans ${library.name}`}
                    onClick={() => {
                      resetInline();
                      setAdding({ libraryId: library.id, parentId: null, level: "building" });
                    }}
                  >
                    <Icon name="i-plus" />
                    <span>Nouveau bâtiment</span>
                  </button>
                </div>

                {addingBuilding ? (
                  <form className="settings-inline-row" onSubmit={(event) => void handleCreate(event)}>
                    <label className="sr-only" htmlFor={`add-bldg-${library.id}`}>
                      Nom du bâtiment
                    </label>
                    <input
                      className="input"
                      id={`add-bldg-${library.id}`}
                      placeholder="Ex : Maison, Bureau, Résidence…"
                      maxLength={80}
                      value={newName}
                      disabled={busy}
                      autoFocus
                      onChange={(event) => setNewName(event.target.value)}
                    />
                    <button className="btn btn--primary btn--small" type="submit" disabled={busy}>
                      Créer
                    </button>
                    <button className="btn btn--quiet btn--small" type="button" onClick={resetInline} disabled={busy}>
                      Annuler
                    </button>
                  </form>
                ) : null}

                {tree.length > 0 ? (
                  <ul className="location-tree">
                    {tree.map((node) => renderNode(node, library.name))}
                  </ul>
                ) : (
                  <p className="location-manager__empty">
                    Aucun bâtiment dans cette bibliothèque pour l’instant.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
