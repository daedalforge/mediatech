import type { BookView } from "../list-query.js";
import { Icon } from "../icons.js";

interface ViewSwitchProps {
  readonly view: BookView;
  readonly onViewChange: (view: BookView) => void;
}

const VIEW_OPTIONS: readonly { readonly value: BookView; readonly label: string; readonly icon: "i-grid" | "i-list" }[] = [
  { value: "grid", label: "Grille", icon: "i-grid" },
  { value: "list", label: "Liste", icon: "i-list" },
];

/** Choix grille/liste partagé par la barre de contrôle et la feuille mobile. */
export function ViewSwitch({ view, onViewChange }: ViewSwitchProps) {
  return (
    <fieldset className="view-field">
      <legend className="sr-only">Mode d’affichage</legend>
      <div className="view-switch">
        {VIEW_OPTIONS.map((option) => (
          <label className="view-switch__option" key={option.value}>
            <input
              className="vh"
              type="radio"
              name="view-mode"
              value={option.value}
              checked={view === option.value}
              onChange={() => onViewChange(option.value)}
            />
            <span className="view-switch__label">
              <Icon name={option.icon} />
              <span>{option.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
