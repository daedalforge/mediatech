import { useRef, type KeyboardEvent } from "react";
import { FILTER_ORDER, FILTERS, type FilterKey } from "../filters.js";
import { SearchBox } from "./SearchBox.js";

interface LibraryToolbarProps {
  readonly counts: Record<FilterKey, number>;
  readonly activeFilter: FilterKey;
  readonly query: string;
  readonly onFilterChange: (filter: FilterKey) => void;
  readonly onQueryChange: (query: string) => void;
  readonly showSearch?: boolean;
}

export function LibraryToolbar({
  counts,
  activeFilter,
  query,
  onFilterChange,
  onQueryChange,
  showSearch = true,
}: LibraryToolbarProps) {
  const tabRefs = useRef(new Map<FilterKey, HTMLButtonElement>());

  function focusTab(filter: FilterKey): void {
    window.setTimeout(() => tabRefs.current.get(filter)?.focus(), 0);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % FILTER_ORDER.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + FILTER_ORDER.length) % FILTER_ORDER.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = FILTER_ORDER.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = FILTER_ORDER[nextIndex];
    if (!next) return;
    onFilterChange(next);
    focusTab(next);
  }

  return (
    <div className="toolbar">
      <div className="tabs-scroller">
        <div className="tabs" role="tablist" aria-label="Filtrer par statut">
          {FILTER_ORDER.map((key, index) => {
            const selected = key === activeFilter;
            return (
              <button
                key={key}
                ref={(node) => {
                  if (node) tabRefs.current.set(key, node);
                  else tabRefs.current.delete(key);
                }}
                className="tab"
                type="button"
                role="tab"
                id={`tab-${key}`}
                aria-selected={selected}
                aria-controls="library-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => onFilterChange(key)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {FILTERS[key].tabLabel} <span className="tab__count">{counts[key]}</span>
              </button>
            );
          })}
        </div>
      </div>
      {showSearch ? (
        <SearchBox
          inputId="search-input"
          formLabel="Rechercher dans vos livres"
          label="Rechercher dans toute la bibliothèque : titre, auteur, ISBN, tags, description, type, emplacement ou personne du prêt en cours"
          placeholder="Rechercher dans toute la bibliothèque"
          value={query}
          onChange={onQueryChange}
          ariaControls="library-panel"
        />
      ) : null}
    </div>
  );
}
