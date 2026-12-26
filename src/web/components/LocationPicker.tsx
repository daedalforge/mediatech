import { useId } from "react";
import { locationOptions } from "../../domain/locations.js";
import type { Location } from "../../domain/types.js";

interface LocationPickerProps {
  readonly locations: readonly Location[];
  readonly value: string | null;
  readonly onChange: (value: string | null) => void;
  readonly disabled?: boolean;
}

/** Choix d'un emplacement physique dans un formulaire : n'importe quel niveau ou « Non rangé ». */
export function LocationPicker({ locations, value, onChange, disabled }: LocationPickerProps) {
  const selectId = useId();
  const hintId = `${selectId}-hint`;
  return (
    <div className="field">
      <div className="field__row">
        <label className="field__label" htmlFor={selectId}>Emplacement</label>
        <span className="field__tag">Facultatif</span>
      </div>
      <select
        className="input"
        id={selectId}
        name="location"
        value={value ?? ""}
        aria-describedby={hintId}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      >
        <option value="">Non rangé</option>
        {locationOptions(locations).map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <p className="field__hint" id={hintId}>
        Choisissez un bâtiment, une salle ou une étagère. Laissez « Non rangé » pour ne pas
        ranger le livre.
      </p>
    </div>
  );
}
