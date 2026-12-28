import {
  buildLocationTree,
  countBooksInLibrary,
  countBooksInLocation,
  countUnlocatedBooks,
  type LocationNode,
} from "../../domain/locations.js";
import type { Book, Library, Location } from "../../domain/types.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";

interface LocationManagerDialogProps {
  readonly open: boolean;
  readonly libraries: readonly Library[];
  readonly locations: readonly Location[];
  readonly books: readonly Book[];
  readonly onClose: () => void;
  readonly onNewBuilding: (libraryId: string) => void;
  readonly onAddChild: (parent: Location) => void;
  readonly onRename: (location: Location) => void;
  readonly onDelete: (location: Location) => void;
  readonly onShowUnlocated: () => void;
}

interface ManagerNodeProps {
  readonly node: LocationNode;
  readonly libraryName: string;
  readonly locations: readonly Location[];
  readonly books: readonly Book[];
  readonly onAddChild: (parent: Location) => void;
  readonly onRename: (location: Location) => void;
  readonly onDelete: (location: Location) => void;
}

function ManagerNode({
  node,
  libraryName,
  locations,
  books,
  onAddChild,
  onRename,
  onDelete,
}: ManagerNodeProps) {
  const count = countBooksInLocation(books, locations, node.id);
  const fullLabel = `${libraryName} › ${node.pathLabel}`;
  const canAddChild = node.level !== "shelf";
  const childLabel = node.level === "building" ? "une salle" : "une étagère";
  return (
    <li className={`location-node location-node--${node.level}`}>
      <div className="location-row">
        <div className="location-row__main">
          <span className="location-row__name">{node.name}</span>
          <span className="location-row__count">{count}</span>
        </div>
        <div className="location-row__actions">
          {canAddChild ? (
            <button
              className="icon-btn"
              type="button"
              onClick={() => onAddChild(node)}
              aria-label={`Ajouter ${childLabel} dans ${fullLabel}`}
              title={`Ajouter ${childLabel}`}
            >
              <Icon name="i-plus" />
            </button>
          ) : null}
          <button
              className="icon-btn"
              type="button"
              onClick={() => onRename(node)}
              aria-label={`Renommer ${fullLabel}`}
            title="Renommer"
          >
            <Icon name="i-pencil" />
          </button>
          <button
              className="icon-btn location-row__delete"
              type="button"
              onClick={() => onDelete(node)}
              aria-label={`Supprimer ${fullLabel}`}
            title="Supprimer"
          >
            <Icon name="i-trash" />
          </button>
        </div>
      </div>
      {node.children.length > 0 ? (
        <ul className="location-tree">
          {node.children.map((child) => (
            <ManagerNode
              key={child.id}
              node={child}
              libraryName={libraryName}
              locations={locations}
              books={books}
              onAddChild={onAddChild}
              onRename={onRename}
              onDelete={onDelete}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function LocationManagerDialog({
  open,
  libraries,
  locations,
  books,
  onClose,
  onNewBuilding,
  onAddChild,
  onRename,
  onDelete,
  onShowUnlocated,
}: LocationManagerDialogProps) {
  const unlocated = countUnlocatedBooks(books);
  return (
    <Modal open={open} className="dialog dialog--location-manager" labelledBy="location-manager-heading" onClose={onClose}>
      <div className="dialog__head">
        <h2 className="dialog__title" id="location-manager-heading">Gérer les emplacements</h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>
      <p className="dialog__text">
        Chaque bibliothèque est la racine de ses emplacements. Les emplacements sont partagés avec ses membres ; supprimer un emplacement ne supprime pas les livres, ils deviennent « Non rangés ».
      </p>
      <div className="location-unlocated">
        <Icon name="i-pin" />
        <span>Non rangés</span>
        <span className="location-unlocated__count">{unlocated}</span>
        {unlocated > 0 ? (
          <button className="linklike location-unlocated__link" type="button" onClick={onShowUnlocated}>
            Voir les livres
          </button>
        ) : null}
      </div>
      {libraries.length === 0 ? (
        <p className="location-manager__empty">Aucune bibliothèque pour l’instant.</p>
      ) : (
        <ul className="location-tree location-manager__tree">
          {libraries.map((library) => {
            const libraryLocations = locations.filter(
              (location) => location.libraryId === library.id,
            );
            const tree = buildLocationTree(libraryLocations);
            return (
              <li className="location-node location-node--library" key={library.id}>
                <div className="location-row">
                  <div className="location-row__main">
                    <span className="location-row__name">{library.name}</span>
                    <span className="location-row__count">
                      {countBooksInLibrary(books, library.id)}
                    </span>
                  </div>
                  <div className="location-row__actions">
                    <button
                      className="btn btn--quiet btn--small"
                      type="button"
                      onClick={() => onNewBuilding(library.id)}
                      aria-label={`Ajouter un bâtiment dans ${library.name}`}
                    >
                      <Icon name="i-plus" />
                      <span>Nouveau bâtiment</span>
                    </button>
                  </div>
                </div>
                {tree.length > 0 ? (
                  <ul className="location-tree">
                    {tree.map((node) => (
                      <ManagerNode
                        key={node.id}
                        node={node}
                        libraryName={library.name}
                        locations={locations}
                        books={books}
                        onAddChild={onAddChild}
                        onRename={onRename}
                        onDelete={onDelete}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="location-manager__empty">
                    Aucun bâtiment dans cette bibliothèque pour l’instant.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="form-actions">
        <button className="btn btn--quiet" type="button" onClick={onClose}>
          Fermer
        </button>
      </div>
    </Modal>
  );
}
