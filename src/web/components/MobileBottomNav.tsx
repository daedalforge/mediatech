import { Icon } from "../icons.js";

interface MobileBottomNavProps {
  readonly active?: "carnet" | "assistant" | "settings";
  readonly canOpenAssistant: boolean;
  readonly invitationsCount: number;
  readonly onOpenCarnet: () => void;
  readonly onOpenAssistant: (trigger: HTMLElement) => void;
  readonly onOpenSettings: () => void;
}

/**
 * Navigation principale du carnet mobile. Les destinations ouvrent les espaces
 * existants sans changer les règles métier.
 */
export function MobileBottomNav({
  active = "carnet",
  canOpenAssistant,
  invitationsCount,
  onOpenCarnet,
  onOpenAssistant,
  onOpenSettings,
}: MobileBottomNavProps) {
  const settingsLabel =
    invitationsCount > 0
      ? `Réglages, ${invitationsCount} invitation${invitationsCount > 1 ? "s" : ""} en attente`
      : "Réglages";

  return (
    <nav className="mobile-bottom-nav" aria-label="Navigation principale">
      <button
        className={`mobile-bottom-nav__item${active === "carnet" ? " is-active" : ""}`}
        type="button"
        onClick={onOpenCarnet}
        aria-current={active === "carnet" ? "page" : undefined}
      >
        <Icon name="i-books" />
        <span>Carnet</span>
      </button>
      <button
        className={`mobile-bottom-nav__item${active === "assistant" ? " is-active" : ""}`}
        type="button"
        onClick={(event) => onOpenAssistant(event.currentTarget)}
        aria-current={active === "assistant" ? "page" : undefined}
        disabled={!canOpenAssistant}
        aria-label="Ouvrir le bibliothécaire"
        aria-haspopup="dialog"
        data-drawer-trigger=""
      >
        <Icon name="i-sparkle" />
        <span>Bibliothécaire</span>
      </button>
      <button
        className={`mobile-bottom-nav__item${active === "settings" ? " is-active" : ""}`}
        type="button"
        onClick={onOpenSettings}
        aria-current={active === "settings" ? "page" : undefined}
        aria-label={settingsLabel}
        aria-haspopup="dialog"
      >
        <Icon name="i-sliders" />
        <span>Réglages</span>
        {invitationsCount > 0 ? (
          <span className="mobile-bottom-nav__badge" aria-hidden="true">
            {invitationsCount}
          </span>
        ) : null}
      </button>
    </nav>
  );
}
