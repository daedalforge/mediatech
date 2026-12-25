import { useEffect, useState } from "react";
import { toErrorMessage } from "../format.js";
import { Modal } from "./Modal.js";

interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  readonly danger?: boolean;
  readonly onConfirm: () => Promise<void>;
  readonly onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setBusy(false);
      setError("");
    }
  }, [open]);

  async function handleConfirm(): Promise<void> {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (cause) {
      setError(toErrorMessage(cause, "L’action a échoué."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} className="dialog dialog--confirm" labelledBy="confirm-title" onClose={onClose}>
      <h2 className="dialog__title" id="confirm-title">{title}</h2>
      <p className="dialog__text">{body}</p>
      {error ? <p className="panel__alert" role="alert">{error}</p> : null}
      <div className="form-actions">
        <button className="btn btn--quiet" type="button" onClick={onClose} disabled={busy} data-autofocus>
          Annuler
        </button>
        <button
          className={`btn ${danger ? "btn--danger" : "btn--primary"}`}
          type="button"
          onClick={() => void handleConfirm()}
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? "En cours…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
