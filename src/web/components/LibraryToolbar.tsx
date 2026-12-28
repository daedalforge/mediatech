import { Icon } from "../icons.js";
import { SearchBox } from "./SearchBox.js";

interface LibraryToolbarProps {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly onAdd: () => void;
}

/** Barre de recherche de la liste desktop ; les filtres vivent dans le panneau dédié. */
export function LibraryToolbar({ query, onQueryChange, onAdd }: LibraryToolbarProps) {
  return (
    <div className="toolbar toolbar--search">
      <SearchBox
        inputId="search-input"
        formLabel="Rechercher dans vos livres"
        label="Rechercher dans tous les livres : titre, auteur, ISBN, tags, description, type, bibliothèque, emplacement ou personne du prêt en cours"
        placeholder="Rechercher dans tous les livres"
        value={query}
        onChange={onQueryChange}
        ariaControls="library-panel"
      />
      <button
        className="toolbar__add"
        type="button"
        onClick={onAdd}
        aria-label="Ajouter un livre"
      >
        <Icon name="i-plus" />
      </button>
    </div>
  );
}
