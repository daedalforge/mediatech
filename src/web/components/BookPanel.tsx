import { Fragment, useEffect, useState, type ChangeEvent, type RefObject } from "react";
import {
  READING_STATUSES,
  READING_STATUS_LABELS,
  type Book,
  type LoanView,
  type Rating,
  type ReadingStatus,
} from "../../domain/types.js";
import type { CoverMetadata } from "../../shared/api.js";
import {
  compactIsbn,
  coverUrlForIsbn,
  isAllowedCoverContentType,
  MAX_COVER_BYTES,
} from "../../shared/covers.js";
import { formatFrDate, statusKey, toErrorMessage } from "../format.js";
import { Icon, statusIconName } from "../icons.js";
import {
  missingInfoMessage,
  missingInfoStateForBook,
  planMissingInfo,
  type MissingInfoOutcome,
} from "../missing-info.js";
import { Cover } from "./Cover.js";
import { Drawer } from "./Drawer.js";
import { LoanBadge } from "./LoanBadge.js";
import { TagList } from "./TagList.js";

const RATINGS: readonly Rating[] = [1, 2, 3, 4, 5];

interface BookPanelProps {
  readonly book: Book | null;
  readonly locationLabel: string | null;
  readonly loans: readonly LoanView[];
  readonly onClose: () => void;
  readonly returnFocusRef: RefObject<HTMLElement | null>;
  readonly onEdit: (book: Book) => void;
  readonly onRemove: (book: Book) => void;
  readonly onMove: (book: Book) => void;
  readonly onOpenLoanDialog: (book: Book, loan: LoanView | null) => void;
  readonly onReturnLoan: (book: Book, loan: LoanView) => Promise<void>;
  readonly onDeleteLoan: (book: Book, loan: LoanView) => void;
  readonly onRetrieveCover: (book: Book) => Promise<void>;
  readonly onRetrieveMissingInfo: (book: Book) => Promise<MissingInfoOutcome>;
  readonly onUploadCover: (book: Book, image: File) => Promise<void>;
  readonly onLoadCoverMetadata: (isbn: string) => Promise<CoverMetadata | null>;
  readonly onUpdateStatus: (id: string, status: ReadingStatus) => Promise<Book>;
  readonly onUpdateRating: (id: string, rating: Rating | null) => Promise<Book>;
  readonly onUpdateReview: (id: string, review: string) => Promise<Book>;
}

interface ReviewState {
  readonly tone: "saved" | "error";
  readonly message: string;
}

export function BookPanel({
  book,
  locationLabel,
  loans,
  onClose,
  returnFocusRef,
  onEdit,
  onRemove,
  onMove,
  onOpenLoanDialog,
  onReturnLoan,
  onDeleteLoan,
  onRetrieveCover,
  onRetrieveMissingInfo,
  onUploadCover,
  onLoadCoverMetadata,
  onUpdateStatus,
  onUpdateRating,
  onUpdateReview,
}: BookPanelProps) {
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
  const [loanBusyId, setLoanBusyId] = useState<string | null>(null);

  useEffect(() => {
    setReviewText(book?.review ?? "");
    setReviewState(null);
    setReviewBusy(false);
    setCoverBusy(false);
    setUploadBusy(false);
    setMissingInfoBusy(false);
    setMissingInfoNotice(null);
    setPanelError("");
    setLoanBusyId(null);
  }, [book?.id]);

  useEffect(() => {
    setReviewText(book?.review ?? "");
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

  async function handleCoverUpload(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0] ?? null;
    input.value = "";
    if (!book || !file || uploadBusy) return;
    if (file.type !== "" && !isAllowedCoverContentType(file.type)) {
      setPanelError("Format d'image non pris en charge. Utilisez JPEG, PNG, WebP ou GIF.");
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setPanelError("L'image ne doit pas dépasser 2 Mo.");
      return;
    }
    setPanelError("");
    setUploadBusy(true);
    try {
      await onUploadCover(book, file);
      setCoverFailed(false);
      setCoverVersion((current) => current + 1);
    } catch (error) {
      setPanelError(toErrorMessage(error, "Impossible de téléverser la couverture."));
    } finally {
      setUploadBusy(false);
    }
  }

  async function handleReviewSave(): Promise<void> {
    if (!book) return;
    setReviewBusy(true);
    setReviewState(null);
    try {
      await onUpdateReview(book.id, reviewText);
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

  async function handleLoanReturn(loan: LoanView): Promise<void> {
    if (!book || loanBusyId !== null) return;
    setPanelError("");
    setLoanBusyId(loan.id);
    try {
      await onReturnLoan(book, loan);
    } catch (error) {
      setPanelError(toErrorMessage(error, "Le prêt n’a pas pu être clôturé."));
    } finally {
      setLoanBusyId(null);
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
                    {!book.isbn ? (
                      <p className="panel__cover-hint">Ajoutez un ISBN pour la récupérer automatiquement.</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="panel__id">
                <h2 className="panel__title" id="panel-title" tabIndex={-1} data-autofocus>{book.title}</h2>
                {book.author ? <p className="panel__author">{book.author}</p> : null}
                {book.isbn ? <p className="panel__isbn">ISBN {book.isbn}</p> : null}
              </div>
            </div>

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
                  <label
                    className={`btn btn--secondary btn--small cover-upload${uploadBusy || coverBusy || missingInfoBusy ? " is-disabled" : ""}`}
                    aria-disabled={uploadBusy || coverBusy || missingInfoBusy ? true : undefined}
                  >
                    {uploadBusy ? "Téléversement…" : "Téléverser une couverture"}
                    <input
                      className="sr-only"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      aria-label="Téléverser une couverture"
                      disabled={uploadBusy || coverBusy || missingInfoBusy}
                      onChange={(event) => void handleCoverUpload(event)}
                    />
                  </label>
                </>
              ) : (
                <label
                  className={`btn btn--quiet btn--small cover-upload${uploadBusy || missingInfoBusy ? " is-disabled" : ""}`}
                  aria-disabled={uploadBusy || missingInfoBusy ? true : undefined}
                >
                  {uploadBusy ? "Téléversement…" : "Changer la couverture"}
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    aria-label="Changer la couverture"
                    disabled={uploadBusy || missingInfoBusy}
                    onChange={(event) => void handleCoverUpload(event)}
                  />
                </label>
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

            {panelError ? <p className="panel__alert" role="alert">{panelError}</p> : null}

            <fieldset className="field">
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

            <section className="panel__section" aria-labelledby="panel-location-label">
              <div className="panel__section-head">
                <h3 className="panel__label" id="panel-location-label">Emplacement</h3>
                <button
                  className="btn btn--secondary btn--small"
                  type="button"
                  onClick={() => onMove(book)}
                >
                  <Icon name="i-pin" />
                  <span>{locationLabel === null ? "Ranger le livre" : "Déplacer"}</span>
                </button>
              </div>
              <div className="location-panel">
                <Icon name="i-pin" />
                <div className="location-panel__text">
                  {locationLabel === null ? (
                    <p className="location-panel__empty">Non rangé</p>
                  ) : (
                    <>
                      <p className="location-panel__path">{locationLabel}</p>
                      <p className="location-panel__note">Partagé avec les membres de la bibliothèque.</p>
                    </>
                  )}
                </div>
              </div>
            </section>

            <section className="panel__section" aria-labelledby="panel-loan-label">
              <div className="panel__section-head">
                <h3 className="panel__label" id="panel-loan-label">Prêt</h3>
                {activeLoan ? (
                  <button
                    className="btn btn--secondary btn--small"
                    type="button"
                    onClick={() => onOpenLoanDialog(book, activeLoan)}
                    aria-label="Modifier le prêt"
                  >
                    <Icon name="i-pencil" />
                    <span>Modifier</span>
                  </button>
                ) : (
                  <button
                    className="btn btn--secondary btn--small"
                    type="button"
                    onClick={() => onOpenLoanDialog(book, null)}
                  >
                    <Icon name="i-plus" />
                    <span>Nouveau prêt</span>
                  </button>
                )}
              </div>
              {activeLoan ? (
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
                <div className="loan-panel loan-panel--empty">
                  <p className="loan-panel__empty">Aucun prêt en cours.</p>
                  <p className="loan-panel__note">
                    Partagé avec les membres de la bibliothèque. Un livre ne peut avoir qu’un prêt
                    en cours.
                  </p>
                </div>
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
              <label className="field__label" htmlFor="review-input">Mon avis</label>
              <textarea
                className="textarea"
                id="review-input"
                name="review"
                rows={4}
                maxLength={2000}
                placeholder="Ce que vous en avez pensé…"
                value={reviewText}
                onChange={(event) => setReviewText(event.target.value)}
              />
              <div className="review__foot">
                <p role="status" className={
                  "review__state" +
                  (reviewState?.tone === "saved" ? " is-saved" : "") +
                  (reviewState?.tone === "error" ? " is-error" : "")
                }>
                  {reviewState?.message ?? ""}
                </p>
                <button
                  className="btn btn--primary btn--small"
                  type="button"
                  onClick={() => void handleReviewSave()}
                  disabled={reviewBusy}
                >
                  {reviewBusy ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </div>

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
