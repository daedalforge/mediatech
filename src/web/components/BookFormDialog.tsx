import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { normalizeTags } from "../../domain/library.js";
import {
  BOOK_TYPE_LABELS,
  BOOK_TYPES,
  READING_STATUSES,
  READING_STATUS_LABELS,
  type Book,
  type BookType,
  type ReadingStatus,
} from "../../domain/types.js";
import type { BookMetadata, CreateBookPayload, UpdateBookPayload } from "../../shared/api.js";
import { plural, quote, statusKey, toErrorMessage } from "../format.js";
import { Icon, statusIconName } from "../icons.js";
import { Cover } from "./Cover.js";
import { Modal } from "./Modal.js";

interface BookFormDialogProps {
  readonly open: boolean;
  readonly mode: "add" | "edit";
  readonly book: Book | null;
  readonly onClose: () => void;
  readonly onCreate: (payload: CreateBookPayload) => Promise<void>;
  readonly onUpdate: (id: string, payload: UpdateBookPayload) => Promise<void>;
  readonly onSearchMetadata: (query: string) => Promise<BookMetadata[]>;
}

interface LookupMessage {
  readonly text: string;
  readonly error?: boolean;
}

export function BookFormDialog({
  open,
  mode,
  book,
  onClose,
  onCreate,
  onUpdate,
  onSearchMetadata,
}: BookFormDialogProps) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [isbn, setIsbn] = useState("");
  const [type, setType] = useState<BookType>("novel");
  const [status, setStatus] = useState<ReadingStatus>("to-read");
  const [tagsText, setTagsText] = useState("");
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [titleError, setTitleError] = useState("");
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResults, setLookupResults] = useState<BookMetadata[]>([]);
  const [lookupMessage, setLookupMessage] = useState<LookupMessage | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const lookupInputRef = useRef<HTMLInputElement>(null);
  const lookupSeq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const editing = mode === "edit" ? book : null;
    setTitle(editing?.title ?? "");
    setAuthor(editing?.author ?? "");
    setIsbn(editing?.isbn ?? "");
    setType(editing?.type ?? "novel");
    setStatus(editing?.status ?? "to-read");
    setTagsText((editing?.tags ?? []).join(", "));
    setDescription(editing?.description ?? "");
    setCover(editing?.cover ?? null);
    setTitleError("");
    setServerError("");
    setSubmitting(false);
    setLookupQuery("");
    setLookupResults([]);
    setLookupMessage(null);
    setLookupBusy(false);
    lookupSeq.current += 1;
  }, [open, mode, book?.id]);

  async function handleLookup(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (lookupBusy) return;
    const query = lookupQuery.trim();
    if (query === "") {
      setLookupResults([]);
      setLookupMessage({ text: "Saisissez un titre, un auteur ou un ISBN." });
      lookupInputRef.current?.focus();
      return;
    }
    const sequence = lookupSeq.current + 1;
    lookupSeq.current = sequence;
    setLookupBusy(true);
    setLookupResults([]);
    setLookupMessage({ text: "Recherche en cours…" });
    try {
      const results = await onSearchMetadata(query);
      if (sequence !== lookupSeq.current) return;
      setLookupResults(results);
      setLookupMessage({
        text:
          results.length === 0
            ? "Aucun livre trouvé. Essayez un autre titre, auteur ou ISBN."
            : `${plural(results.length, "résultat", "résultats")} dans le catalogue. Choisissez un livre pour préremplir le formulaire.`,
      });
    } catch (error) {
      if (sequence !== lookupSeq.current) return;
      setLookupResults([]);
      setLookupMessage({
        text: toErrorMessage(error, "La recherche de métadonnées est indisponible pour le moment."),
        error: true,
      });
    } finally {
      if (sequence === lookupSeq.current) setLookupBusy(false);
    }
  }

  function applyMetadata(candidate: BookMetadata): void {
    setTitle(candidate.title);
    setAuthor(candidate.author);
    setIsbn(candidate.isbn ?? "");
    setType(candidate.type);
    setTagsText(candidate.tags.join(", "));
    setDescription(candidate.description ?? "");
    setCover(candidate.cover);
    setTitleError("");
    setServerError("");
    setLookupResults([]);
    setLookupMessage({
      text: `Informations préremplies pour ${quote(candidate.title)}. Vérifiez-les puis ajoutez le livre.`,
    });
    titleRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    const trimmedTitle = title.trim();
    if (trimmedTitle === "") {
      setTitleError("Le titre est obligatoire.");
      setServerError("");
      titleRef.current?.focus();
      return;
    }
    if (mode === "edit" && !book) {
      setServerError("Livre introuvable.");
      return;
    }
    setSubmitting(true);
    setServerError("");
    const payload: CreateBookPayload = {
      title: trimmedTitle,
      author: author.trim(),
      isbn: isbn.trim() === "" ? null : isbn.trim(),
      type,
      tags: normalizeTags(tagsText.split(",")),
      description: description.trim() === "" ? null : description.trim(),
      cover,
    };
    try {
      if (mode === "add") await onCreate({ ...payload, status });
      else if (book) await onUpdate(book.id, payload);
      onClose();
    } catch (error) {
      setServerError(toErrorMessage(error, "L’enregistrement a échoué."));
    } finally {
      setSubmitting(false);
    }
  }

  const errorSummaryTitle = titleError
    ? "Corrigez l’erreur suivante avant de continuer."
    : "L’enregistrement a échoué.";

  return (
    <Modal open={open} className="dialog" labelledBy="form-heading" onClose={onClose}>
      <div className="dialog__head">
        <h2 className="dialog__title" id="form-heading">{mode === "add" ? "Ajouter un livre" : "Modifier le livre"}</h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>

      {mode === "add" ? (
        <form className="lookup" role="search" aria-labelledby="lookup-title" onSubmit={(event) => void handleLookup(event)}>
          <h3 className="lookup__title" id="lookup-title">Rechercher un livre</h3>
          <p className="lookup__hint" id="lookup-hint">Par titre, auteur ou ISBN. Les ISBN absents d’Open Library sont cherchés à la BnF.</p>
          <div className="lookup__row">
            <label className="sr-only" htmlFor="lookup-input">Titre, auteur ou ISBN</label>
            <input
              ref={lookupInputRef}
              className="input"
              id="lookup-input"
              name="lookup"
              type="search"
              placeholder="Titre, auteur ou ISBN"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="lookup-hint lookup-examples"
              value={lookupQuery}
              onChange={(event) => setLookupQuery(event.target.value)}
            />
            <button className="btn btn--secondary" type="submit" disabled={lookupBusy}>
              {lookupBusy ? "Recherche…" : "Rechercher"}
            </button>
          </div>
          <p className="lookup__examples" id="lookup-examples">Exemples&nbsp;: 9782070368228, «&nbsp;La Peste&nbsp;», «&nbsp;Tolkien&nbsp;».</p>
          <p
            className={`lookup__status${lookupMessage?.error ? " is-error" : ""}`}
            role="status"
            aria-live="polite"
          >
            {lookupMessage?.text ?? ""}
          </p>
          {lookupResults.length > 0 ? (
            <ul className="lookup__results">
              {lookupResults.map((candidate, index) => {
                const label = `Préremplir le formulaire avec ${candidate.title}${candidate.author ? `, de ${candidate.author}` : ""}`;
                const meta = [candidate.author, candidate.isbn ? `ISBN ${candidate.isbn}` : ""].filter(Boolean).join(" · ");
                return (
                  <li key={`${candidate.title}-${candidate.isbn ?? index}`}>
                    <button
                      className="lookup-result"
                      type="button"
                      aria-label={label}
                      onClick={() => applyMetadata(candidate)}
                    >
                      <Cover book={candidate} variant="card" />
                      <span className="lookup-result__text">
                        <span className="lookup-result__title">{candidate.title}</span>
                        <span className="lookup-result__meta">{meta}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="lookup__divider">Ou renseigner manuellement</p>
        </form>
      ) : null}

      <form className="form" id="book-form" noValidate onSubmit={(event) => void handleSubmit(event)} aria-busy={submitting}>
        {titleError || serverError ? (
          <div className="error-summary" role="alert">
            <p className="error-summary__title">{errorSummaryTitle}</p>
            <ul>
              {titleError ? (
                <li>
                  <button
                    className="error-summary__link"
                    type="button"
                    onClick={() => titleRef.current?.focus()}
                  >
                    {titleError}
                  </button>
                </li>
              ) : null}
              {serverError ? <li>{serverError}</li> : null}
            </ul>
          </div>
        ) : null}

        <div className="field field--first">
          <div className="field__row">
            <label className="field__label" htmlFor="book-title">Titre</label>
            <span className="field__tag">Obligatoire</span>
          </div>
          <input
            ref={titleRef}
            className="input"
            id="book-title"
            name="title"
            type="text"
            maxLength={120}
            autoComplete="off"
            required
            aria-required="true"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "book-title-error" : undefined}
            data-autofocus
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (titleError) setTitleError("");
            }}
          />
          {titleError ? (
            <p className="field__error" id="book-title-error">
              <Icon name="i-alert" />
              <span>{titleError}</span>
            </p>
          ) : null}
        </div>

        <div className="form-row">
          <div className="field">
            <div className="field__row">
              <label className="field__label" htmlFor="book-author">Auteur</label>
              <span className="field__tag">Facultatif</span>
            </div>
            <input
              className="input"
              id="book-author"
              name="author"
              type="text"
              maxLength={80}
              autoComplete="off"
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
            />
          </div>
          <div className="field">
            <div className="field__row">
              <label className="field__label" htmlFor="book-isbn">ISBN</label>
              <span className="field__tag">Facultatif</span>
            </div>
            <input
              className="input"
              id="book-isbn"
              name="isbn"
              type="text"
              maxLength={32}
              autoComplete="off"
              spellCheck={false}
              placeholder="978…"
              value={isbn}
              onChange={(event) => setIsbn(event.target.value)}
            />
          </div>
        </div>

        <fieldset className="field">
          <legend className="field__label">Type</legend>
          <div className="chips">
            {BOOK_TYPES.map((bookType) => (
              <Fragment key={bookType}>
                <input
                  className="vh"
                  type="radio"
                  name="book-type"
                  id={`book-type-${bookType}`}
                  value={bookType}
                  checked={type === bookType}
                  onChange={() => setType(bookType)}
                />
                <label className="chip" htmlFor={`book-type-${bookType}`}>{BOOK_TYPE_LABELS[bookType]}</label>
              </Fragment>
            ))}
          </div>
        </fieldset>

        {mode === "add" ? (
          <fieldset className="field">
            <legend className="field__label">Statut initial</legend>
            <div className="segmented">
              {READING_STATUSES.map((initialStatus) => (
                <Fragment key={initialStatus}>
                  <input
                    className="vh"
                    type="radio"
                    name="book-status"
                    id={`book-status-${statusKey(initialStatus)}`}
                    value={initialStatus}
                    checked={status === initialStatus}
                    onChange={() => setStatus(initialStatus)}
                  />
                  <label
                    className="segmented__option"
                    htmlFor={`book-status-${statusKey(initialStatus)}`}
                    data-status={statusKey(initialStatus)}
                  >
                    <Icon name={statusIconName(initialStatus)} />
                    <span>{READING_STATUS_LABELS[initialStatus]}</span>
                  </label>
                </Fragment>
              ))}
            </div>
          </fieldset>
        ) : null}

        <div className="field">
          <div className="field__row">
            <label className="field__label" htmlFor="book-tags">Tags</label>
            <span className="field__tag">Facultatif</span>
          </div>
          <input
            className="input"
            id="book-tags"
            name="tags"
            type="text"
            maxLength={300}
            autoComplete="off"
            placeholder="science-fiction, classique, à relire"
            aria-describedby="book-tags-hint"
            value={tagsText}
            onChange={(event) => setTagsText(event.target.value)}
          />
          <p className="field__hint" id="book-tags-hint">Séparez les tags par des virgules.</p>
        </div>

        <div className="field">
          <div className="field__row">
            <label className="field__label" htmlFor="book-description">Description</label>
            <span className="field__tag">Facultatif</span>
          </div>
          <textarea
            className="textarea"
            id="book-description"
            name="description"
            rows={3}
            maxLength={700}
            placeholder="Un résumé en quelques lignes…"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className="form-actions">
          <button className="btn btn--quiet" type="button" onClick={onClose}>Annuler</button>
          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {mode === "add" ? "Ajouter le livre" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
