import { Icon } from "../icons.js";

interface FilterChipProps {
  readonly label: string;
  readonly removeLabel: string;
  readonly onRemove: () => void;
}

/** Puce de filtre actif avec son bouton de retrait. */
export function FilterChip({ label, removeLabel, onRemove }: FilterChipProps) {
  return (
    <span className="filter-chip">
      <span>{label}</span>
      <button
        className="filter-chip__remove"
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
      >
        <Icon name="i-x" />
      </button>
    </span>
  );
}
