import { Icon } from "../icons.js";
import { ThemeHeaderArt } from "./ThemeHeaderArt.js";

interface MobileAppBarProps {
  readonly title: string;
  readonly summary?: string | undefined;
  readonly canOpenControls: boolean;
  readonly canAdd: boolean;
  readonly activeFilterCount: number;
  readonly onOpenControls: () => void;
  readonly onAdd: () => void;
}

/**
 * En-tête du carnet mobile : titre et compteurs, illustration du thème en fond,
 * recherche et ajout. Les autres espaces passent par la barre basse.
 */
export function MobileAppBar({
  title,
  summary,
  canOpenControls,
  canAdd,
  activeFilterCount,
  onOpenControls,
  onAdd,
}: MobileAppBarProps) {
  const controlsLabel =
    activeFilterCount > 0
      ? `Rechercher et filtrer, ${activeFilterCount} critère${activeFilterCount > 1 ? "s" : ""} actif${activeFilterCount > 1 ? "s" : ""}`
      : "Rechercher et filtrer";

  return (
    <header className="mobile-appbar">
      <ThemeHeaderArt variant="background" />
      <span className="mobile-appbar__veil" aria-hidden="true" />
      <div className="mobile-appbar__inner">
        <div className="mobile-appbar__title-group">
          <h1 className="mobile-appbar__title" id="page-title">
            <span className="mobile-appbar__name">{title}</span>
          </h1>
          {summary ? <p className="mobile-appbar__summary">{summary}</p> : null}
        </div>
        <div className="mobile-appbar__actions">
          {canOpenControls ? (
            <button
              className="icon-btn mobile-appbar__action"
              type="button"
              onClick={onOpenControls}
              aria-label={controlsLabel}
              aria-haspopup="dialog"
            >
              <Icon name="i-search" />
              {activeFilterCount > 0 ? (
                <span className="mobile-appbar__badge" aria-hidden="true">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          ) : null}
          {canAdd ? (
            <button
              className="icon-btn mobile-appbar__action mobile-appbar__action--add"
              type="button"
              onClick={onAdd}
              aria-label="Ajouter un livre"
            >
              <Icon name="i-plus" />
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
