import { FILTERS, type FilterKey } from "../filters.js";
import type { BookView, LoanFilter } from "../list-query.js";
import { Icon } from "../icons.js";
import { SearchBox } from "./SearchBox.js";
import { ViewSwitch } from "./ViewSwitch.js";

const PILL_ORDER: readonly FilterKey[] = ["all", "reading", "to-read", "read"];

interface LibraryControlsProps {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly status: FilterKey;
  readonly statusCounts: Readonly<Record<FilterKey, number>>;
  readonly onStatusChange: (status: FilterKey) => void;
  readonly loanFilter: LoanFilter;
  readonly activeLoanCount: number;
  readonly onToggleLoans: () => void;
  readonly secondaryFilterCount: number;
  readonly onOpenFilters: () => void;
  readonly view: BookView;
  readonly onViewChange: (view: BookView) => void;
  readonly showViewSwitch: boolean;
}

/**
 * Barre de contrôle unifiée (desktop et mobile) : recherche directe, bouton
 * Filtres toujours visible dans la largeur de l'écran, et pilules de statut 1-clic.
 */
export function LibraryControls({
  query,
  onQueryChange,
  status,
  statusCounts,
  onStatusChange,
  loanFilter,
  activeLoanCount,
  onToggleLoans,
  secondaryFilterCount,
  onOpenFilters,
  view,
  onViewChange,
  showViewSwitch,
}: LibraryControlsProps) {
  const loansActive = loanFilter !== "all" && loanFilter !== "none";
  const filterButtonLabel =
    secondaryFilterCount > 0
      ? `Filtres, ${secondaryFilterCount} ${secondaryFilterCount > 1 ? "actifs" : "actif"}`
      : "Filtres";

  return (
    <section className="controls-card" aria-label="Rechercher et filtrer les livres">
      <div className="controls-top">
        <SearchBox
          inputId="search-input"
          formLabel="Rechercher dans vos livres"
          label="Rechercher dans tous les livres : titre, auteur, ISBN, tags, description, bibliothèque, emplacement ou personne du prêt en cours"
          placeholder="Titre, auteur, tag, lieu, prêt…"
          value={query}
          onChange={onQueryChange}
          ariaControls="library-panel"
          className="search--unified"
        />
        <button
          className={`controls-filter-btn${secondaryFilterCount > 0 ? " has-active" : ""}`}
          id="filter-toggle"
          type="button"
          onClick={onOpenFilters}
          aria-haspopup="dialog"
          aria-label={filterButtonLabel}
        >
          <Icon name="i-filter" />
          <span aria-hidden="true">Filtres</span>
          {secondaryFilterCount > 0 ? (
            <span className="controls-filter-btn__badge" aria-hidden="true">
              {secondaryFilterCount}
            </span>
          ) : null}
        </button>
        {showViewSwitch ? <ViewSwitch view={view} onViewChange={onViewChange} /> : null}
      </div>

      <div className="pills-row" role="group" aria-label="Filtrer par statut ou prêt">
        {PILL_ORDER.map((key) => {
          const active = status === key && !loansActive;
          return (
            <button
              key={key}
              className={`status-pill-btn${active ? " is-active" : ""}`}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (loansActive && key === "all") onToggleLoans();
                onStatusChange(key);
              }}
            >
              <span>{FILTERS[key].tabLabel}</span>
              <span className="status-pill-btn__count">{statusCounts[key]}</span>
            </button>
          );
        })}
        <span className="pills-sep" aria-hidden="true" />
        <button
          className={`status-pill-btn status-pill-btn--loan${loansActive ? " is-active" : ""}`}
          type="button"
          aria-pressed={loansActive}
          onClick={onToggleLoans}
        >
          <span>Prêts</span>
          <span className="status-pill-btn__count">{activeLoanCount}</span>
        </button>
      </div>
    </section>
  );
}
