import { Fragment, useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  MAX_LOAN_COUNTERPARTY_LENGTH,
  isDateOnly,
} from "../../domain/loans.js";
import {
  LOAN_DIRECTIONS,
  type LoanDirection,
  type LoanView,
} from "../../domain/types.js";
import type { CreateLoanPayload } from "../../shared/api.js";
import { quote, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";

interface LoanDialogProps {
  readonly open: boolean;
  readonly bookTitle: string;
  readonly loan: LoanView | null;
  readonly today: string;
  readonly suggestions: readonly string[];
  readonly onClose: () => void;
  readonly onSubmit: (payload: CreateLoanPayload) => Promise<void>;
}

const DIRECTION_LABELS: Record<LoanDirection, string> = {
  lent: "Prêté à quelqu’un",
  borrowed: "Emprunté à quelqu’un",
};

export function LoanDialog({
  open,
  bookTitle,
  loan,
  today,
  suggestions,
  onClose,
  onSubmit,
}: LoanDialogProps) {
  const uid = useId();
  const listId = `loan-people-${uid}`;
  const titleId = `loan-heading-${uid}`;
  const [direction, setDirection] = useState<LoanDirection>("lent");
  const [counterparty, setCounterparty] = useState("");
  const [loanedOn, setLoanedOn] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [nameError, setNameError] = useState("");
  const [dateError, setDateError] = useState("");
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const loanedOnRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDirection(loan?.direction ?? "lent");
    setCounterparty(loan?.counterparty ?? "");
    setLoanedOn(loan?.loanedOn ?? today);
    setDueOn(loan?.dueOn ?? "");
    setNameError("");
    setDateError("");
    setServerError("");
    setSubmitting(false);
  }, [open, loan, today]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    const name = counterparty.trim();
    let invalid = false;
    if (name === "") {
      setNameError("Indiquez le nom de la personne.");
      invalid = true;
    } else {
      setNameError("");
    }
    if (!isDateOnly(loanedOn)) {
      setDateError("La date du prêt est obligatoire.");
      invalid = true;
    } else if (dueOn !== "" && !isDateOnly(dueOn)) {
      setDateError("La date de retour prévue est invalide.");
      invalid = true;
    } else if (dueOn !== "" && dueOn < loanedOn) {
      setDateError("La date de retour prévue ne peut pas précéder la date du prêt.");
      invalid = true;
    } else {
      setDateError("");
    }
    if (invalid) {
      if (name === "") nameRef.current?.focus();
      else loanedOnRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setServerError("");
    try {
      await onSubmit({
        direction,
        counterparty: name,
        loanedOn,
        dueOn: dueOn === "" ? null : dueOn,
      });
      onClose();
    } catch (error) {
      setServerError(toErrorMessage(error, "Le prêt n’a pas pu être enregistré."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      className="dialog dialog--loan"
      labelledBy={titleId}
      onClose={onClose}
      dismissible={false}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id={titleId}>
          {loan ? "Modifier le prêt" : "Enregistrer un prêt"}
        </h2>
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
      <p className="dialog__text">
        Pour {quote(bookTitle)}. La personne n’a pas besoin de compte : son nom est libre.
        Le prêt est partagé avec les membres de la bibliothèque.
      </p>
      <form className="form loan-form" noValidate onSubmit={(event) => void handleSubmit(event)} aria-busy={submitting}>
        {serverError ? <p className="panel__alert" role="alert">{serverError}</p> : null}
        <fieldset className="field field--first">
          <legend className="field__label">Sens du prêt</legend>
          <div className="segmented segmented--two">
            {LOAN_DIRECTIONS.map((option) => (
              <Fragment key={option}>
                <input
                  className="vh"
                  type="radio"
                  name={`loan-direction-${uid}`}
                  id={`loan-direction-${option}-${uid}`}
                  value={option}
                  checked={direction === option}
                  onChange={() => setDirection(option)}
                />
                <label
                  className="segmented__option"
                  htmlFor={`loan-direction-${option}-${uid}`}
                >
                  <Icon name="i-loan" />
                  <span>{DIRECTION_LABELS[option]}</span>
                </label>
              </Fragment>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <div className="field__row">
            <label className="field__label" htmlFor={`loan-people-${uid}`}>
              {direction === "lent" ? "Prêté à" : "Emprunté à"}
            </label>
            <span className="field__tag">Obligatoire</span>
          </div>
          <input
            ref={nameRef}
            className="input"
            id={`loan-people-${uid}`}
            name="counterparty"
            type="text"
            autoComplete="off"
            list={listId}
            maxLength={MAX_LOAN_COUNTERPARTY_LENGTH}
            placeholder={direction === "lent" ? "Ex. Marie, la médiathèque…" : "Ex. Paul, un ami…"}
            value={counterparty}
            aria-invalid={nameError !== "" ? true : undefined}
            aria-describedby={nameError !== "" ? `loan-people-error-${uid}` : undefined}
            data-autofocus
            onChange={(event) => setCounterparty(event.target.value)}
          />
          <datalist id={listId}>
            {suggestions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {nameError ? (
            <p className="field__error" id={`loan-people-error-${uid}`} role="alert">
              {nameError}
            </p>
          ) : (
            <p className="field__hint">
              Les noms déjà utilisés dans la bibliothèque et les membres locaux sont suggérés.
            </p>
          )}
        </div>
        <div className="form-row">
          <div className="field">
            <div className="field__row">
              <label className="field__label" htmlFor={`loan-date-${uid}`}>
                Date du prêt
              </label>
              <span className="field__tag">Obligatoire</span>
            </div>
            <input
              ref={loanedOnRef}
              className="input"
              id={`loan-date-${uid}`}
              name="loanedOn"
              type="date"
              value={loanedOn}
              aria-invalid={dateError !== "" ? true : undefined}
              aria-describedby={dateError !== "" ? `loan-date-error-${uid}` : undefined}
              onChange={(event) => setLoanedOn(event.target.value)}
            />
          </div>
          <div className="field">
            <div className="field__row">
              <label className="field__label" htmlFor={`loan-due-${uid}`}>
                Retour prévu le
              </label>
              <span className="field__tag">Facultatif</span>
            </div>
            <input
              className="input"
              id={`loan-due-${uid}`}
              name="dueOn"
              type="date"
              value={dueOn}
              min={loanedOn === "" ? undefined : loanedOn}
              onChange={(event) => setDueOn(event.target.value)}
            />
          </div>
        </div>
        {dateError ? (
          <p className="field__error" id={`loan-date-error-${uid}`} role="alert">
            {dateError}
          </p>
        ) : null}
        <div className="form-actions">
          <button className="btn btn--quiet" type="button" onClick={onClose} disabled={submitting}>
            Annuler
          </button>
          <button className="btn btn--primary" type="submit" disabled={submitting} aria-busy={submitting}>
            {submitting ? "Enregistrement…" : loan ? "Enregistrer les modifications" : "Enregistrer le prêt"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
