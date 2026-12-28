import { useEffect, useRef, useState, type FormEvent } from "react";
import { MAX_LOCATION_NAME_LENGTH } from "../../domain/locations.js";
import { toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";

interface LocationNameDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly hint: string;
  readonly initialName: string;
  readonly submitLabel: string;
  readonly onClose: () => void;
  readonly onSubmit: (name: string) => Promise<void>;
}

export function LocationNameDialog({
  open,
  title,
  hint,
  initialName,
  submitLabel,
  onClose,
  onSubmit,
}: LocationNameDialogProps) {
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setNameError("");
    setServerError("");
    setSubmitting(false);
  }, [open, initialName, title]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    const trimmed = name.trim();
    if (trimmed === "") {
      setNameError("Donnez un nom à cet emplacement.");
      setServerError("");
      nameRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setNameError("");
    setServerError("");
    try {
      await onSubmit(trimmed);
      onClose();
    } catch (error) {
      setServerError(toErrorMessage(error, "L’enregistrement a échoué."));
    } finally {
      setSubmitting(false);
    }
  }

  const hasError = nameError !== "" || serverError !== "";

  return (
    <Modal
      open={open}
      className="dialog dialog--small"
      labelledBy="location-name-heading"
      onClose={onClose}
      dismissible={false}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="location-name-heading">{title}</h2>
        <button
          className="icon-btn dialog__close"
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          disabled={submitting}
        >
          <Icon name="i-x" />
        </button>
      </div>
      <form className="form" noValidate onSubmit={(event) => void handleSubmit(event)} aria-busy={submitting}>
        {hasError ? (
          <div className="error-summary" role="alert">
            <p className="error-summary__title">
              {nameError
                ? "Corrigez l’erreur suivante avant de continuer."
                : "L’enregistrement a échoué."}
            </p>
            <ul>
              {nameError ? <li>{nameError}</li> : null}
              {serverError ? <li>{serverError}</li> : null}
            </ul>
          </div>
        ) : null}
        <div className="field field--first">
          <label className="field__label" htmlFor="location-name">Nom</label>
          <input
            ref={nameRef}
            className="input"
            id="location-name"
            name="name"
            type="text"
            maxLength={MAX_LOCATION_NAME_LENGTH}
            autoComplete="off"
            required
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "location-name-error" : "location-name-hint"}
            data-autofocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (nameError) setNameError("");
              if (serverError) setServerError("");
            }}
          />
          {nameError ? (
            <p className="field__error" id="location-name-error">
              <Icon name="i-alert" />
              <span>{nameError}</span>
            </p>
          ) : (
            <p className="field__hint" id="location-name-hint">{hint}</p>
          )}
        </div>
        <div className="form-actions">
          <button className="btn btn--quiet" type="button" onClick={onClose} disabled={submitting}>
            Annuler
          </button>
          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
