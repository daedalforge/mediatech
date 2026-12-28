import type { ChangeEvent } from "react";
import { Icon } from "../icons.js";

interface CoverUploadButtonProps {
  readonly label: string;
  readonly onFile: (file: File) => void | Promise<void>;
  readonly busy?: boolean | undefined;
  readonly busyLabel?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly variant?: "secondary" | "quiet" | undefined;
  readonly icon?: "i-camera" | undefined;
  readonly capture?: "environment" | undefined;
  readonly describedBy?: string | undefined;
}

/**
 * Bouton de téléversement d'une image (couverture ou photo de description). Avec `capture="environment"`, le navigateur
 * mobile ouvre directement l'appareil photo ; sans capture, il propose les fichiers existants.
 */
export function CoverUploadButton({
  label,
  onFile,
  busy = false,
  busyLabel = "Téléversement…",
  disabled = false,
  variant = "secondary",
  icon,
  capture,
  describedBy,
}: CoverUploadButtonProps) {
  const isDisabled = busy || disabled;

  async function handleChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0] ?? null;
    input.value = "";
    if (!file || isDisabled) return;
    await onFile(file);
  }

  return (
    <label
      className={`btn btn--${variant} btn--small cover-upload${isDisabled ? " is-disabled" : ""}${
        capture ? " cover-upload--camera" : ""
      }`}
      aria-disabled={isDisabled || undefined}
    >
      {icon ? <Icon name={icon} /> : null}
      <span>{busy ? busyLabel : label}</span>
      <input
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        capture={capture}
        aria-label={label}
        disabled={isDisabled}
        aria-describedby={describedBy}
        onChange={(event) => void handleChange(event)}
      />
    </label>
  );
}
