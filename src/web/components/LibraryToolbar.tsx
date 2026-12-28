import { SearchBox } from "./SearchBox.js";

interface LibraryToolbarProps {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
}

/** Barre de recherche de la liste desktop ; les filtres vivent dans le panneau dédié. */
export function LibraryToolbar({ query, onQueryChange }: LibraryToolbarProps) {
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
    </div>
  );
}
