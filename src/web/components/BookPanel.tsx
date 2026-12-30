import { Fragment, useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { locationOptions } from "../../domain/locations.js";
import {
  READING_STATUSES,
  READING_STATUS_LABELS,
  type Book,
  type LoanDirection,
  type LoanView,
  type Location,
  type Rating,
  type ReadingStatus,
} from "../../domain/types.js";
import type { CoverMetadata, CreateLoanPayload } from "../../shared/api.js";
import { compactIsbn, coverUrlForIsbn } from "../../shared/covers.js";
import { formatFrDate, statusKey, toErrorMessage } from "../format.js";
import { prepareCoverImage } from "../cover-image.js";
import { Icon, statusIconName } from "../icons.js";
import {
  missingInfoMessage,
  missingInfoStateForBook,
  planMissingInfo,
  type MissingInfoOutcome,
} from "../missing-info.js";
import { Cover } from "./Cover.js";
import { CoverUploadButton } from "./CoverUploadButton.js";
import { Drawer } from "./Drawer.js";
import { LoanBadge } from "./LoanBadge.js";
import { TagList } from "./TagList.js";

const RATINGS: readonly Rating[] = [1, 2, 3, 4, 5];
const REVIEW_AUTOSAVE_MS = 650;

type PanelTab = "reading" | "copy";

interface BookPanelProps {
  readonly book: Book | null;
  readonly libraryName?: string | undefined;
  readonly locationLabel: string | null;
  readonly libraryLocations?: readonly Location[] | undefined;
  readonly loans: readonly LoanView[];
  readonly loansToday?: string | undefined;
  readonly loanSuggestions?: readonly string[] | undefined;
  readonly onClose: () => void;
  readonly returnFocusRef: RefObject<HTMLElement | null>;
  readonly onEdit: (book: Book) => void;
  readonly onRemove: (book: Book) => void;
  readonly onMoveInline: (book: Book, locationId: string | null) => Promise<void>;
  readonly onSaveLoanInline: (
    book: Book,
    existingLoanId: string | null,
    payload: CreateLoanPayload,
  ) => Promise<void>;
  readonly onReturnLoan: (book: Book, loan: LoanView) => Promise<void>;
  readonly onDeleteLoan: (book: Book, loan: LoanView) => void;
  readonly onRetrieveCover: (book: Book) => Promise<void>;
  readonly onRetrieveMissingInfo: (book: Book) => Promise<MissingInfoOutcome>;
  readonly onUploadCover: (book: Book, image: File) => Promise<void>;
  /** Point d'injection pour les tests ; le redimensionnement navigateur est utilisé par défaut. */
  readonly prepareCover?: ((image: File) => Promise<File>) | undefined;
  readonly onLoadCoverMetadata: (isbn: string) => Promise<CoverMetadata | null>;
  readonly onUpdateStatus: (id: string, status: ReadingStatus) => Promise<Book>;
  readonly onUpdateRating: (id: string, rating: Rating | null) => Promise<Book>;
  readonly onUpdateReview: (id: string, review: string) => Promise<Book>;
}

interface ReviewState {
  readonly tone: "saved" | "error" | "saving";
  readonly message: string;
}

export function BookPanel({
  book,
  libraryName,
  locationLabel,
  libraryLocations = [],
  loans,
  loansToday = "",
  loanSuggestions = [],
  onClose,
  returnFocusRef,
  onEdit,
  onRemove,
  onMoveInline,
  onSaveLoanInline,
  onReturnLoan,
  onDeleteLoan,
  onRetrieveCover,
  onRetrieveMissingInfo,
  onUploadCover,
  prepareCover,
  onLoadCoverMetadata,
  onUpdateStatus,
  onUpdateRating,
  onUpdateReview,
}: BookPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>("reading");
  const [reviewText, setReviewText] = useState("");
  const [reviewState, setReviewState] = useState<ReviewState | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [missingInfoBusy, setMissingInfoBusy] = useState(false);
  const [missingInfoNotice, setMissingInfoNotice] = useState<{
    readonly text: string;
    readonly error: boolean;
  } | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);
  const [coverVersion, setCoverVersion] = useState(0);
  const [coverMetadata, setCoverMetadata] = useState<CoverMetadata | null>(null);
  const [panelError, setPanelError] = useState("");
  const [locationBusy, setLocationBusy] = useState(false);
  const [loanBusyId, setLoanBusyId] = useState<string | null>(null);
  const [editingLoanId, setEditingLoanId] = useState<string | null>(null);
  const [loanDir, setLoanDir] = useState<LoanDirection>("lent");
  const [loanPerson, setLoanPerson] = useState("");
  const [loanedOn, setLoanedOn] = useState("");
  const [loanDueOn, setLoanDueOn] = useState("");
  const [loanFormError, setLoanFormError] = useState("");
  const [loanSaving, setLoanSaving] = useState(false);
  const savedReviewRef = useRef("");
  const autosaveTimerRef = useRef<number | null>(null);
  const datalistId = useId();

  useEffect(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const initialReview = book?.review ?? "";
    savedReviewRef.current = initialReview;
    setActiveTab("reading");
    setReviewText(initialReview);
    setReviewState(null);
    setReviewBusy(false);
    setCoverBusy(false);
    setUploadBusy(false);
    setMissingInfoBusy(false);
    setMissingInfoNotice(null);
    setPanelError("");
    setLocationBusy(false);
    setLoanBusyId(null);
    setEditingLoanId(null);
    setLoanDir("lent");
    setLoanPerson("");
    setLoanedOn(loansToday);
    setLoanDueOn("");
    setLoanFormError("");
    setLoanSaving(false);
  }, [book?.id, loansToday]);

  useEffect(() => {
    const next = book?.review ?? "";
    savedReviewRef.current = next;
    setReviewText(next);
  }, [book?.review]);

  useEffect(() => {
    setCoverFailed(false);
  }, [book?.id, book?.cover]);

  useEffect(() => {
    let cancelled = false;
    setCoverMetadata(null);
    if (book === null || book.cover === null || book.isbn === null) return;
    const compact = compactIsbn(book.isbn);
    if (compact === null || book.cover !== coverUrlForIsbn(compact)) return;
    void onLoadCoverMetadata(compact)
      .then((metadata) => {
        if (!cancelled) setCoverMetadata(metadata);
      })
      .catch(() => {
        // La mention de provenance est facultative : son absence ne bloque pas la fiche.
      });
    return () => {
      cancelled = true;
    };
  }, [book?.id, book?.cover, book?.isbn, onLoadCoverMetadata]);

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  async function saveReviewValue(value: string): Promise<void> {
    if (!book) return;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    setReviewBusy(true);
    setReviewState({ tone: "saving", message: "Enregistrement…" });
    try {
      await onUpdateReview(book.id, value);
      savedReviewRef.current = value;
      setReviewState({ tone: "saved", message: "Avis enregistré." });
    } catch (error) {
      setReviewState({
        tone: "error",
        message: toErrorMessage(error, "Impossible d’enregistrer l’avis."),
      });
    } finally {
      setReviewBusy(false);
    }
  }

  function handleReviewChange(value: string): void {
    setReviewText(value);
    if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
    if (value === savedReviewRef.current) {
      setReviewState(null);
      return;
    }
    setReviewState({ tone: "saving", message: "Sauvegarde automatique…" });
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void saveReviewValue(value);
    }, REVIEW_AUTOSAVE_MS);
  }

  function handleReviewBlur(): void {
    if (reviewText !== savedReviewRef.current && !reviewBusy) {
      void saveReviewValue(reviewText);
    }
  }

  async function handleStatusChange(next: ReadingStatus): Promise<void> {
    if (!book || book.status === next) return;
    setPanelError("");
    try {
      await onUpdateStatus(book.id, next);
    } catch (error) {
      setPanelError(toErrorMessage(error, "Le statut n’a pas pu être enregistré."));
    }
  }

  async function handleRatingChange(next: Rating | null): Promise<void> {
    if (!book) return;
    setPanelError("");
    try {
      await onUpdateRating(book.id, next);
    } catch (error) {
      setPanelError(toErrorMessage(error, "La note n’a pas pu être enregistrée."));
    }
  }

  async function handleLocationChange(nextLocationId: string | null): Promise<void> {
    if (!book || locationBusy) return;
    setPanelError("");
    setLocationBusy(true);
    try {
      await onMoveInline(book, nextLocationId);
    } catch (error) {
      setPanelError(toErrorMessage(error, "Impossible de modifier l’emplacement."));
    } finally {
      setLocationBusy(false);
    }
  }

  async function handleCoverRetrieve(): Promise<void> {
    if (!book) return;
    setPanelError("");
    setCoverBusy(true);
    try {
      await onRetrieveCover(book);
      setCoverFailed(false);
      setCoverVersion((current) => current + 1);
    } catch (error) {
      setPanelError(toErrorMessage(error, "Impossible de récupérer la couverture."));
    } finally {
      setCoverBusy(false);
    }
  }

  async function handleMissingInfoRetrieve(): Promise<void> {
    if (!book || missingInfoBusy) return;
    setPanelError("");
    setMissingInfoBusy(true);
    setMissingInfoNotice(null);
    try {
      const outcome = await onRetrieveMissingInfo(book);
      setMissingInfoNotice(missingInfoMessage(outcome.filled, outcome.failures));
    } catch (error) {
      setPanelError(
        toErrorMessage(error, "Impossible de récupérer les informations manquantes."),
      );
    } finally {
      setMissingInfoBusy(false);
    }
  }

  async function handleCoverFile(file: File): Promise<void> {
    if (!book || uploadBusy) return;
    setPanelError("");
    setUploadBusy(true);
    try {
      const prepared = await (prepareCover ?? prepareCoverImage)(file);
      await onUploadCover(book, prepared);
      setCoverFailed(false);
      setCoverVersion((current) => current + 1);
    } catch (error) {
      setPanelError(toErrorMessage(error, "Impossible de téléverser la couverture."));
    } finally {
      setUploadBusy(false);
    }
  }

  async function handleLoanReturn(loan: LoanView): Promise<void> {
    if (!book || loanBusyId !== null) return;
    setPanelError("");
    setLoanBusyId(loan.id);
    try {
      await onReturnLoan(book, loan);
      setEditingLoanId(null);
    } catch (error) {
      setPanelError(toErrorMessage(error, "Le prêt n’a pas pu être clôturé."));
    } finally {
      setLoanBusyId(null);
    }
  }

  function startEditLoan(loan: LoanView): void {
    setEditingLoanId(loan.id);
    setLoanDir(loan.direction);
    setLoanPerson(loan.counterparty);
    setLoanedOn(loan.loanedOn);
    setLoanDueOn(loan.dueOn ?? "");
    setLoanFormError("");
  }

  async function handleLoanSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!book || loanSaving) return;
    const person = loanPerson.trim();
    if (person === "") {
      setLoanFormError("Indiquez le nom de la personne.");
      return;
    }
    const effectiveLoanedOn = loanedOn.trim() || loansToday;
    if (loanDueOn !== "" && effectiveLoanedOn !== "" && loanDueOn < effectiveLoanedOn) {
      setLoanFormError("La date de retour prévu ne peut pas précéder la date du prêt.");
      return;
    }
    setLoanFormError("");
    setLoanSaving(true);
    try {
      await onSaveLoanInline(book, editingLoanId, {
        direction: loanDir,
        counterparty: person,
        ...(effectiveLoanedOn !== "" ? { loanedOn: effectiveLoanedOn } : {}),
        dueOn: loanDueOn.trim() === "" ? null : loanDueOn.trim(),
      });
      setEditingLoanId(null);
      setLoanPerson("");
      setLoanDueOn("");
    } catch (error) {
      setLoanFormError(toErrorMessage(error, "Le prêt n’a pas pu être enregistré."));
    } finally {
      setLoanSaving(false);
    }
  }

  const activeLoan = book ? (loans.find((loan) => loan.returnedOn === null) ?? null) : null;
  const loanHistory = book
    ? loans
        .filter((loan) => loan.returnedOn !== null)
        .sort((first, second) => (second.returnedOn ?? "").localeCompare(first.returnedOn ?? ""))
    : [];
  const missingInfoPlan = book ? planMissingInfo(missingInfoStateForBook(book)) : null;
  const showMissingInfoButton =
    missingInfoPlan !== null && missingInfoPlan.needsMetadata && missingInfoPlan.canSearch;
  const locChoices = locationOptions(libraryLocations);

  return (
    <Drawer
      open={book !== null}
      className="panel"
      labelledBy="panel-title"
      focusKey={book?.id ?? null}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
    >
      {book ? (
        <>
          <div className="panel__bar">
            <span className="panel__bar-label">Fiche du livre</span>
            <button className="icon-btn" type="button" onClick={onClose} aria-label="Fermer la fiche">
              <Icon name="i-x" />
            </button>
          </div>
          <div className="panel__body">
            <div className="panel__head">
              <div className="panel__cover">
                <Cover
                  key={`${book.id}-${coverVersion}`}
                  book={book}
                  variant="large"
                  onError={() => setCoverFailed(true)}
                />
                {book.cover === null || coverFailed ? (
                  <div className="panel__cover-missing">
                    <p>Couverture manquante</p>
                  </div>
                ) : null}
              </div>
              <div className="panel__id">
                <h2 className="panel__title" id="panel-title" tabIndex={-1} data-autofocus>
                  {book.title}
                </h2>
                {book.author ? <p className="panel__author">{book.author}</p> : null}
                {libraryName ? <p className="panel__library-pill">{libraryName}</p> : null}
                {book.isbn ? <p className="panel__isbn">ISBN {book.isbn}</p> : null}
              </div>
            </div>

            {panelError ? <p className="panel__alert" role="alert">{panelError}</p> : null}

            <div className="panel-tabs" role="tablist" aria-label="Sections de la fiche">
              <button
                className={`panel-tabs__btn${activeTab === "reading" ? " is-active" : ""}`}
                type="button"
                role="tab"
                id="panel-tab-reading"
                aria-selected={activeTab === "reading"}
                aria-controls="panel-tabpanel-reading"
                onClick={() => setActiveTab("reading")}
              >
                Ma lecture
              </button>
              <button
                className={`panel-tabs__btn${activeTab === "copy" ? " is-active" : ""}`}
                type="button"
                role="tab"
                id="panel-tab-copy"
                aria-selected={activeTab === "copy"}
                aria-controls="panel-tabpanel-copy"
                onClick={() => setActiveTab("copy")}
              >
                Exemplaire &amp; prêt
                {activeLoan ? <span className="panel-tabs__dot" aria-hidden="true" /> : null}
              </button>
            </div>

            {activeTab === "reading" ? (
              <div
                id="panel-tabpanel-reading"
                role="tabpanel"
                aria-labelledby="panel-tab-reading"
              >
                <fieldset className="field field--first">
                  <legend className="field__label">Statut</legend>
                  <div className="segmented">
                    {READING_STATUSES.map((status) => (
                      <Fragment key={status}>
                        <input
                          className="vh"
                          type="radio"
                          name="panel-status"
                          id={`ps-${statusKey(status)}`}
                          value={status}
                          checked={book.status === status}
                          onChange={() => void handleStatusChange(status)}
                        />
                        <label
                          className="segmented__option"
                          htmlFor={`ps-${statusKey(status)}`}
                          data-status={statusKey(status)}
                        >
                          <Icon name={statusIconName(status)} />
                          <span>{READING_STATUS_LABELS[status]}</span>
                        </label>
                      </Fragment>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="field">
                  <legend className="field__label">Note</legend>
                  <div className="rating">
                    <div className="stars">
                      {RATINGS.map((value) => (
                        <Fragment key={value}>
                          <input
                            className="vh star-input"
                            type="radio"
                            name="panel-rating"
                            id={`rating-${value}`}
                            value={value}
                            aria-label={`${value} sur 5`}
                            checked={book.rating === value}
                            onChange={() => void handleRatingChange(value)}
                          />
                          <label
                            className={`star-label${book.rating !== null && value <= book.rating ? " is-on" : ""}`}
                            htmlFor={`rating-${value}`}
                          >
                            <Icon name="i-star" className="icon star-icon" />
                          </label>
                        </Fragment>
                      ))}
                    </div>
                    <div className="rating__meta">
                      <span className="rating__value">
                        {book.rating ? `${book.rating} sur 5` : "Non noté"}
                      </span>
                      {book.rating !== null ? (
                        <button
                          className="linklike linklike--small"
                          type="button"
                          onClick={() => void handleRatingChange(null)}
                        >
                          Effacer la note
                        </button>
                      ) : null}
                    </div>
                  </div>
                </fieldset>

                <div className="field">
                  <div className="field__row">
                    <label className="field__label" htmlFor="review-input">Mon avis</label>
                    <span className="field__tag">Sauvegarde automatique</span>
                  </div>
                  <textarea
                    className="textarea"
                    id="review-input"
                    name="review"
                    rows={4}
                    maxLength={2000}
                    placeholder="Ce que vous en avez pensé…"
                    value={reviewText}
                    onChange={(event) => handleReviewChange(event.target.value)}
                    onBlur={handleReviewBlur}
                  />
                  <div className="review__foot">
                    <p
                      role="status"
                      className={
                        "review__state" +
                        (reviewState?.tone === "saved" ? " is-saved" : "") +
                        (reviewState?.tone === "error" ? " is-error" : "")
                      }
                    >
                      {reviewState?.message ?? ""}
                    </p>
                    <button
                      className="btn btn--secondary btn--small"
                      type="button"
                      onClick={() => void saveReviewValue(reviewText)}
                      disabled={reviewBusy}
                    >
                      {reviewBusy ? "Enregistrement…" : "Enregistrer"}
                    </button>
                  </div>
                </div>

                <dl className="panel__dates">
                  <div className="dates__row">
                    <dt>Ajouté le</dt>
                    <dd><time dateTime={book.addedOn}>{formatFrDate(book.addedOn)}</time></dd>
                  </div>
                  {book.startedOn ? (
                    <div className="dates__row">
                      <dt>Commencé le</dt>
                      <dd><time dateTime={book.startedOn}>{formatFrDate(book.startedOn)}</time></dd>
                    </div>
                  ) : null}
                  {book.finishedOn ? (
                    <div className="dates__row">
                      <dt>Terminé le</dt>
                      <dd><time dateTime={book.finishedOn}>{formatFrDate(book.finishedOn)}</time></dd>
                    </div>
                  ) : null}
                </dl>

                {book.tags.length > 0 ? (
                  <section className="panel__section" aria-labelledby="panel-tags-label">
                    <h3 className="panel__label" id="panel-tags-label">Tags</h3>
                    <TagList tags={book.tags} />
                  </section>
                ) : null}

                {book.description ? (
                  <section className="panel__section" aria-labelledby="panel-description-label">
                    <h3 className="panel__label" id="panel-description-label">Description</h3>
                    <p className="panel__desc">{book.description}</p>
                  </section>
                ) : null}
              </div>
            ) : (
              <div
                id="panel-tabpanel-copy"
                role="tabpanel"
                aria-labelledby="panel-tab-copy"
              >
                <section className="panel__section panel__section--first" aria-labelledby="panel-location-label">
                  <h3 className="panel__label" id="panel-location-label">Emplacement</h3>
                  <div className="inline-panel-card">
                    <label className="sr-only" htmlFor="panel-location-select">
                      Choisir l’emplacement du livre
                    </label>
                    <select
                      className="input"
                      id="panel-location-select"
                      value={book.locationId ?? ""}
                      disabled={locationBusy}
                      onChange={(event) =>
                        void handleLocationChange(event.target.value === "" ? null : event.target.value)
                      }
                    >
                      <option value="">Non rangé</option>
                      {locChoices.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <p className="location-panel__note">
                      {locationLabel ?? "Non rangé"} · Partagé avec les membres de la bibliothèque.
                    </p>
                  </div>
                </section>

                <section className="panel__section" aria-labelledby="panel-loan-label">
                  <div className="panel__section-head">
                    <h3 className="panel__label" id="panel-loan-label">Prêt</h3>
                    {activeLoan && editingLoanId === null ? (
                      <button
                        className="btn btn--secondary btn--small"
                        type="button"
                        onClick={() => startEditLoan(activeLoan)}
                        aria-label="Modifier le prêt"
                      >
                        <Icon name="i-pencil" />
                        <span>Modifier</span>
                      </button>
                    ) : null}
                  </div>

                  {activeLoan && editingLoanId === null ? (
                    <div
                      className={`loan-panel${activeLoan.state === "overdue" ? " is-overdue" : ""}`}
                    >
                      <LoanBadge loan={activeLoan} showDue={false} />
                      <dl className="loan-panel__dates">
                        <div className="dates__row">
                          <dt>Depuis le</dt>
                          <dd>
                            <time dateTime={activeLoan.loanedOn}>{formatFrDate(activeLoan.loanedOn)}</time>
                          </dd>
                        </div>
                        {activeLoan.dueOn ? (
                          <div className="dates__row">
                            <dt>Retour prévu</dt>
                            <dd>
                              <time dateTime={activeLoan.dueOn}>{formatFrDate(activeLoan.dueOn)}</time>
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                      <div className="loan-panel__actions">
                        <button
                          className="btn btn--primary btn--small"
                          type="button"
                          onClick={() => void handleLoanReturn(activeLoan)}
                          disabled={loanBusyId !== null}
                          aria-busy={loanBusyId === activeLoan.id}
                        >
                          {loanBusyId === activeLoan.id ? "Enregistrement…" : "Marquer comme rendu"}
                        </button>
                        <button
                          className="linklike linklike--danger linklike--small"
                          type="button"
                          onClick={() => onDeleteLoan(book, activeLoan)}
                        >
                          Supprimer le prêt
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form className="inline-panel-card" onSubmit={(event) => void handleLoanSubmit(event)} noValidate>
                      <div className="inline-loan-row">
                        <label className="sr-only" htmlFor="panel-loan-dir">Sens du prêt</label>
                        <select
                          className="input inline-loan-dir"
                          id="panel-loan-dir"
                          value={loanDir}
                          disabled={loanSaving}
                          onChange={(event) => setLoanDir(event.target.value as LoanDirection)}
                        >
                          <option value="lent">Prêté à</option>
                          <option value="borrowed">Emprunté à</option>
                        </select>
                        <label className="sr-only" htmlFor="panel-loan-person">Nom de la personne</label>
                        <input
                          className="input"
                          id="panel-loan-person"
                          list={datalistId}
                          maxLength={120}
                          placeholder="Nom de la personne"
                          value={loanPerson}
                          disabled={loanSaving}
                          onChange={(event) => setLoanPerson(event.target.value)}
                        />
                        <datalist id={datalistId}>
                          {loanSuggestions.map((name) => (
                            <option key={name} value={name} />
                          ))}
                        </datalist>
                      </div>
                      <div className="inline-loan-dates">
                        <div className="field field--first">
                          <label className="field__label" htmlFor="panel-loan-date">Date du prêt</label>
                          <input
                            className="input"
                            id="panel-loan-date"
                            type="date"
                            value={loanedOn}
                            disabled={loanSaving}
                            onChange={(event) => setLoanedOn(event.target.value)}
                          />
                        </div>
                        <div className="field">
                          <label className="field__label" htmlFor="panel-loan-due">Retour prévu (facultatif)</label>
                          <input
                            className="input"
                            id="panel-loan-due"
                            type="date"
                            value={loanDueOn}
                            disabled={loanSaving}
                            onChange={(event) => setLoanDueOn(event.target.value)}
                          />
                        </div>
                      </div>
                      {loanFormError ? (
                        <p className="field__message is-error" role="alert">{loanFormError}</p>
                      ) : null}
                      <div className="inline-loan-actions">
                        <button
                          className="btn btn--primary btn--small"
                          type="submit"
                          disabled={loanSaving}
                        >
                          {loanSaving
                            ? "Enregistrement…"
                            : editingLoanId !== null
                              ? "Mettre à jour"
                              : "Enregistrer le prêt"}
                        </button>
                        {editingLoanId !== null ? (
                          <button
                            className="btn btn--quiet btn--small"
                            type="button"
                            onClick={() => {
                              setEditingLoanId(null);
                              setLoanFormError("");
                            }}
                          >
                            Annuler
                          </button>
                        ) : null}
                      </div>
                    </form>
                  )}

                  {loanHistory.length > 0 ? (
                    <div className="loan-panel__history">
                      <h4 className="loan-panel__history-title">Historique</h4>
                      <ul className="loan-history">
                        {loanHistory.map((loan) => (
                          <li key={loan.id} className="loan-history__item">
                            <LoanBadge loan={loan} />
                            <button
                              className="icon-btn loan-history__delete"
                              type="button"
                              onClick={() => onDeleteLoan(book, loan)}
                              aria-label={`Supprimer le prêt de ${loan.counterparty}`}
                            >
                              <Icon name="i-trash" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </section>

                <section className="panel__section" aria-labelledby="panel-cover-actions-label">
                  <h3 className="panel__label" id="panel-cover-actions-label">Couverture &amp; informations</h3>
                  <div className="panel__cover-actions">
                    {book.cover === null || coverFailed ? (
                      <>
                        {book.isbn ? (
                          <button
                            className="btn btn--secondary btn--small"
                            type="button"
                            onClick={() => void handleCoverRetrieve()}
                            disabled={coverBusy || uploadBusy || missingInfoBusy}
                            aria-busy={coverBusy}
                          >
                            {coverBusy ? "Recherche…" : "Récupérer la couverture"}
                          </button>
                        ) : null}
                        <CoverUploadButton
                          label="Téléverser une couverture"
                          busy={uploadBusy}
                          disabled={coverBusy || missingInfoBusy}
                          onFile={handleCoverFile}
                        />
                        <CoverUploadButton
                          label="Prendre une photo"
                          variant="secondary"
                          icon="i-camera"
                          capture="environment"
                          disabled={uploadBusy || coverBusy || missingInfoBusy}
                          onFile={handleCoverFile}
                        />
                      </>
                    ) : (
                      <>
                        <CoverUploadButton
                          label="Changer la couverture"
                          variant="quiet"
                          busy={uploadBusy}
                          disabled={missingInfoBusy}
                          onFile={handleCoverFile}
                        />
                        <CoverUploadButton
                          label="Prendre une photo"
                          variant="quiet"
                          icon="i-camera"
                          capture="environment"
                          disabled={uploadBusy || missingInfoBusy}
                          onFile={handleCoverFile}
                        />
                      </>
                    )}
                    {showMissingInfoButton ? (
                      <button
                        className="btn btn--secondary btn--small"
                        type="button"
                        onClick={() => void handleMissingInfoRetrieve()}
                        disabled={missingInfoBusy || coverBusy || uploadBusy}
                        aria-busy={missingInfoBusy}
                      >
                        {missingInfoBusy ? "Recherche…" : "Rechercher les informations manquantes"}
                      </button>
                    ) : null}
                  </div>
                  {missingInfoNotice ? (
                    <p
                      className={missingInfoNotice.error ? "field__message is-error" : "field__message"}
                      role={missingInfoNotice.error ? "alert" : "status"}
                    >
                      {missingInfoNotice.text}
                    </p>
                  ) : null}
                  {coverMetadata?.source === "bnf" ? (
                    <p className="panel__cover-credit">
                      Couverture : Bibliothèque nationale de France (Catalogue général) — récupérée le{" "}
                      <time dateTime={coverMetadata.fetchedAt.slice(0, 10)}>
                        {formatFrDate(coverMetadata.fetchedAt.slice(0, 10))}
                      </time>.
                    </p>
                  ) : null}
                </section>
              </div>
            )}

            <div className="panel__actions">
              <button className="btn btn--secondary" type="button" onClick={() => onEdit(book)}>
                <Icon name="i-pencil" />
                <span>Modifier</span>
              </button>
              <button className="linklike linklike--danger" type="button" onClick={() => onRemove(book)}>
                <Icon name="i-trash" />
                <span>Retirer de la bibliothèque</span>
              </button>
            </div>
          </div>
        </>
      ) : null}
    </Drawer>
  );
}
