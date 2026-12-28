import { useEffect, useRef, useState, type FormEvent } from "react";
import { MAX_LIBRARY_NAME_LENGTH } from "../../domain/accounts.js";
import type { Library } from "../../domain/types.js";
import { toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";

interface LibraryFormDialogProps {
  readonly open: boolean;
  readonly mode: "create" | "edit";
  readonly library: Library | null;
  readonly onClose: () => void;
  readonly onCreate: (name: string) => Promise<void>;
  readonly onRename: (id: string, name: string) => Promise<void>;
}

export function LibraryFormDialog({
  open,
  mode,
  library,
  onClose,
  onCreate,
  onRename,
}: LibraryFormDialogProps) {
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(mode === "edit" ? (library?.name ?? "") : "");
    setNameError("");
    setServerError("");
    setSubmitting(false);
  }, [open, mode, library?.id]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    const trimmed = name.trim();
    if (trimmed === "") {
      setNameError("Le nom de la bibliothèque est obligatoire.");
      setServerError("");
      nameRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setNameError("");
    setServerError("");
    try {
      if (mode === "create") await onCreate(trimmed);
      else if (library) await onRename(library.id, trimmed);
      onClose();
    } catch (error) {
      setServerError(toErrorMessage(error, "L'enregistrement a échoué."));
    } finally {
      setSubmitting(false);
    }
  }

  const title = mode === "create" ? "Nouvelle bibliothèque" : "Renommer la bibliothèque";
  const hasError = nameError !== "" || serverError !== "";

  return (
    <Modal
      open={open}
      className="dialog"
      labelledBy="library-form-heading"
      onClose={onClose}
      dismissible={false}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="library-form-heading">{title}</h2>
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
          <label className="field__label" htmlFor="library-name">Nom de la bibliothèque</label>
          <input
            ref={nameRef}
            className="input"
            id="library-name"
            name="name"
            type="text"
            maxLength={MAX_LIBRARY_NAME_LENGTH}
            autoComplete="off"
            required
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "library-name-error" : "library-name-hint"}
            data-autofocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (nameError) setNameError("");
              if (serverError) setServerError("");
            }}
          />
          {nameError ? (
            <p className="field__error" id="library-name-error">
              <Icon name="i-alert" />
              <span>{nameError}</span>
            </p>
          ) : (
            <p className="field__hint" id="library-name-hint">
              Ce nom est visible par les membres de la bibliothèque.
            </p>
          )}
        </div>
        <div className="form-actions">
          <button className="btn btn--quiet" type="button" onClick={onClose} disabled={submitting}>
            Annuler
          </button>
          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {mode === "create" ? "Créer la bibliothèque" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
