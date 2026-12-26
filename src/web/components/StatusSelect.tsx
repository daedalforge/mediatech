import { useState } from "react";
import {
  READING_STATUSES,
  READING_STATUS_LABELS,
  type ReadingStatus,
} from "../../domain/types.js";
import { statusKey } from "../format.js";
import { Icon, statusIconName } from "../icons.js";

interface StatusSelectProps {
  readonly title: string;
  readonly status: ReadingStatus;
  readonly onChange: (status: ReadingStatus) => Promise<void>;
}

/** Sélecteur de statut compact pour les cartes et la vue liste. */
export function StatusSelect({ title, status, onChange }: StatusSelectProps) {
  const [pending, setPending] = useState<ReadingStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = pending ?? status;

  async function handleChange(next: ReadingStatus): Promise<void> {
    if (next === status || busy) return;
    setBusy(true);
    setPending(next);
    try {
      await onChange(next);
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return (
    <span className={`status-select status-select--${statusKey(shown)}`}>
      <Icon name={statusIconName(shown)} className="icon status-select__status" />
      <select
        className="status-select__control"
        aria-label={`Statut de ${title}`}
        aria-busy={busy}
        value={shown}
        disabled={busy}
        onChange={(event) => {
          const next = READING_STATUSES.find((value) => value === event.target.value);
          if (next) void handleChange(next);
        }}
      >
        {READING_STATUSES.map((value) => (
          <option key={value} value={value}>
            {READING_STATUS_LABELS[value]}
          </option>
        ))}
      </select>
      <Icon name="i-chevron-down" className="icon status-select__chevron" />
    </span>
  );
}
