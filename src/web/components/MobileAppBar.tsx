import { Icon } from "../icons.js";

interface MobileAppBarProps {
  readonly title: string;
  readonly canOpenLibraries: boolean;
  readonly canOpenControls: boolean;
  readonly activeFilterCount: number;
  readonly invitationsCount: number;
  readonly canOpenAssistant: boolean;
  readonly onOpenLibraries: () => void;
  readonly onOpenControls: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenAssistant: (trigger: HTMLElement) => void;
}

/** Barre compacte du carnet mobile : bibliothèque, recherche et réglages. */
export function MobileAppBar({
  title,
  canOpenLibraries,
  canOpenControls,
  activeFilterCount,
  invitationsCount,
  canOpenAssistant,
  onOpenLibraries,
  onOpenControls,
  onOpenSettings,
  onOpenAssistant,
}: MobileAppBarProps) {
  const controlsLabel =
    activeFilterCount > 0
      ? `Rechercher et filtrer, ${activeFilterCount} critère${activeFilterCount > 1 ? "s" : ""} actif${activeFilterCount > 1 ? "s" : ""}`
      : "Rechercher et filtrer";
  const settingsLabel =
    invitationsCount > 0
      ? `Réglages, ${invitationsCount} invitation${invitationsCount > 1 ? "s" : ""} en attente`
      : "Réglages";

  return (
    <header className="mobile-appbar">
      <h1 className="mobile-appbar__title" id="page-title">
        {canOpenLibraries ? (
          <button
            className="mobile-appbar__library"
            type="button"
            onClick={onOpenLibraries}
            aria-haspopup="dialog"
          >
            <span className="mobile-appbar__name">{title}</span>
            <Icon name="i-chevron-down" />
          </button>
        ) : (
          <span className="mobile-appbar__name">{title}</span>
        )}
      </h1>
      <div className="mobile-appbar__actions">
        {canOpenAssistant ? (
          <button
            className="icon-btn mobile-appbar__action"
            type="button"
            onClick={(event) => onOpenAssistant(event.currentTarget)}
            aria-label="Ouvrir le bibliothécaire"
            aria-haspopup="dialog"
            data-drawer-trigger=""
          >
            <Icon name="i-sparkle" />
          </button>
        ) : null}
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
        <button
          className="icon-btn mobile-appbar__action"
          type="button"
          onClick={onOpenSettings}
          aria-label={settingsLabel}
          aria-haspopup="dialog"
        >
          <Icon name="i-more" />
          {invitationsCount > 0 ? (
            <span className="mobile-appbar__badge" aria-hidden="true">
              {invitationsCount}
            </span>
          ) : null}
        </button>
      </div>
    </header>
  );
}
