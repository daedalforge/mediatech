import { useRef, type KeyboardEvent } from "react";
import { FILTER_ORDER, FILTERS, type FilterKey } from "../filters.js";
import { Icon } from "../icons.js";

interface LibraryToolbarProps {
  readonly counts: Record<FilterKey, number>;
  readonly activeFilter: FilterKey;
  readonly query: string;
  readonly onFilterChange: (filter: FilterKey) => void;
  readonly onQueryChange: (query: string) => void;
}

export function LibraryToolbar({
  counts,
  activeFilter,
  query,
  onFilterChange,
  onQueryChange,
}: LibraryToolbarProps) {
  const tabRefs = useRef(new Map<FilterKey, HTMLButtonElement>());
  const searchRef = useRef<HTMLInputElement>(null);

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
      <form
        className="search"
        role="search"
        aria-label="Rechercher dans vos livres"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className="sr-only" htmlFor="search-input">
          Rechercher dans toute la bibliothèque : titre, auteur, ISBN, tags, description, type ou emplacement
        </label>
        <Icon name="i-search" className="icon search__icon" />
        <input
          ref={searchRef}
          className="search__input"
          id="search-input"
          name="q"
          type="search"
          placeholder="Rechercher dans toute la bibliothèque"
          autoComplete="off"
          spellCheck={false}
          aria-controls="library-panel"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {query ? (
          <button
            className="search__clear"
            type="button"
            aria-label="Effacer la recherche"
            onClick={() => {
              onQueryChange("");
              searchRef.current?.focus();
            }}
          >
            <Icon name="i-x" />
          </button>
        ) : null}
      </form>
    </div>
  );
}
