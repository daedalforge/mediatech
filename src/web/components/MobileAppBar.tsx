import { useEffect, useState } from "react";
import { Icon } from "../icons.js";
import { ThemeHeaderArt } from "./ThemeHeaderArt.js";

interface MobileAppBarProps {
  readonly title: string;
  readonly summary?: string | undefined;
  readonly canOpenControls?: boolean | undefined;
  readonly canAdd: boolean;
  readonly activeFilterCount?: number | undefined;
  readonly onOpenControls?: (() => void) | undefined;
  readonly onAdd: () => void;
}

/**
 * Couche fixe du carnet mobile : titre, compteurs et ajout.
 * Le bandeau illustré reste dans le flux et défile avec la liste.
 */
export function MobileAppBar({
  title,
  summary,
  canOpenControls = false,
  canAdd,
  activeFilterCount = 0,
  onOpenControls,
  onAdd,
}: MobileAppBarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const syncScroll = () => setScrolled(window.scrollY > 6);
    syncScroll();
    window.addEventListener("scroll", syncScroll, { passive: true });
    return () => window.removeEventListener("scroll", syncScroll);
  }, []);

  const controlsLabel =
    activeFilterCount > 0
      ? `Rechercher et filtrer, ${activeFilterCount} critère${activeFilterCount > 1 ? "s" : ""} actif${activeFilterCount > 1 ? "s" : ""}`
      : "Rechercher et filtrer";

  return (
    <>
      <header className={`mobile-appbar${scrolled ? " is-scrolled" : ""}`}>
        <div className="mobile-appbar__inner">
          <div className="mobile-appbar__title-group">
            <h1 className="mobile-appbar__title" id="page-title">
              <span className="mobile-appbar__name">{title}</span>
            </h1>
            {summary ? <p className="mobile-appbar__summary">{summary}</p> : null}
          </div>
          <div className="mobile-appbar__actions">
            {canOpenControls && onOpenControls ? (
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
      <div className="mobile-theme-band">
        <ThemeHeaderArt variant="background" />
        <span className="mobile-theme-band__veil" aria-hidden="true" />
      </div>
    </>
  );
}
