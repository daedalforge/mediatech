import { useEffect, useMemo, useState, type FormEvent } from "react";
import { normalizeTag } from "../../domain/library.js";
import type { Book } from "../../domain/types.js";
import type { LibrarySummary } from "../../shared/api.js";
import { plural, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";
import { SearchBox } from "./SearchBox.js";

interface TagsDialogProps {
  readonly open: boolean;
  readonly books: readonly Book[];
  readonly libraries: readonly LibrarySummary[];
  readonly sheet: boolean;
  readonly onApply: (from: string, to: string | null) => Promise<void>;
  readonly onClose: () => void;
}

interface TagGroup {
  readonly library: LibrarySummary;
  readonly bookCount: number;
  readonly tags: readonly { readonly name: string; readonly count: number }[];
}

function tagsForBooks(books: readonly Book[]): { readonly bookCount: number; readonly tags: readonly { name: string; count: number }[] } {
  const counts = new Map<string, number>();
  for (const book of books) {
    for (const tag of book.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return {
    bookCount: books.length,
    tags: [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((left, right) => left.name.localeCompare(right.name, "fr")),
  };
}

/** Vue et gestion des tags : renommer (fusionner vers un tag existant) ou retirer un tag. */
export function TagsDialog({ open, books, libraries, sheet, onApply, onClose }: TagsDialogProps) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ readonly from: string; readonly value: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ readonly error: boolean; readonly text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setEditing(null);
    setConfirmDelete(null);
    setBusy(null);
    setFeedback(null);
  }, [open]);

  const allTags = useMemo(() => {
    const names = new Set<string>();
    const librariesWithTags = new Set<string>();
    for (const book of books) {
      if (book.tags.length > 0) librariesWithTags.add(book.libraryId);
      for (const tag of book.tags) names.add(tag);
    }
    return { count: names.size, libraries: librariesWithTags.size };
  }, [books]);

  const groups = useMemo<TagGroup[]>(() => {
    const needle = normalizeTag(query);
    return libraries
      .map((library) => {
        const libraryBooks = books.filter((book) => book.libraryId === library.id);
        const tags = tagsForBooks(libraryBooks).tags.filter(
          (tag) => needle === "" || tag.name.includes(needle),
        );
        return { library, bookCount: libraryBooks.length, tags };
      })
      .filter((group) => group.tags.length > 0);
  }, [books, libraries, query]);

  async function apply(from: string, to: string | null): Promise<void> {
    if (busy) return;
    setBusy(from);
    setFeedback(null);
    try {
      await onApply(from, to);
      setEditing(null);
      setConfirmDelete(null);
      setFeedback({
        error: false,
        text:
          to === null
            ? `Le tag ${from} a été retiré des livres concernés.`
            : `Le tag ${from} a été renommé en ${to}.`,
      });
    } catch (error) {
      setFeedback({
        error: true,
        text: toErrorMessage(error, "Le tag n’a pas pu être mis à jour."),
      });
    } finally {
      setBusy(null);
    }
  }

  function submitRename(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!editing || busy) return;
    const next = normalizeTag(editing.value);
    if (next === "") {
      setFeedback({ error: true, text: "Le nom du tag est obligatoire." });
      return;
    }
    if (next === editing.from) {
      setEditing(null);
      return;
    }
    void apply(editing.from, next);
  }

  const totalForTag = (tag: string): number =>
    books.filter((book) => book.tags.includes(tag)).length;

  return (
    <Modal
      open={open}
      className={`dialog dialog--tags${sheet ? " dialog--mobile-sheet" : ""}`}
      labelledBy="tags-dialog-title"
      onClose={onClose}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="tags-dialog-title">
          Tags
        </h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>
      <p className="dialog__text">
        Renommer vers un tag existant fusionne les deux. Supprimer un tag ne supprime jamais de livre.
      </p>

      <SearchBox
        inputId="tag-search-input"
        formLabel="Filtrer les tags"
        label="Filtrer les tags"
        placeholder="Filtrer les tags"
        value={query}
        onChange={setQuery}
        className="tags-search"
      />

      {feedback ? (
        <p className={feedback.error ? "share-feedback is-error" : "share-feedback"} role="alert">
          {feedback.error ? <Icon name="i-alert" /> : null}
          <span>{feedback.text}</span>
        </p>
      ) : null}

      {allTags.count === 0 ? (
        <p className="dialog__text tags-empty">Aucun tag pour l’instant. Ajoutez-en depuis la fiche d’un livre.</p>
      ) : groups.length === 0 ? (
        <p className="dialog__text tags-empty">Aucun tag ne correspond à votre filtre.</p>
      ) : (
        <>
          <p className="tags-summary">
            {plural(allTags.count, "tag", "tags")} dans {plural(allTags.libraries, "bibliothèque", "bibliothèques")}
          </p>
          {groups.map((group) => (
            <section className="tags-group" key={group.library.id} aria-labelledby={`tags-group-${group.library.id}`}>
              <div className="tags-group__head">
                <h3 className="tags-group__name" id={`tags-group-${group.library.id}`}>
                  {group.library.name}
                </h3>
                <p className="tags-group__detail">
                  {plural(group.tags.length, "tag", "tags")} · {plural(group.bookCount, "livre", "livres")}
                </p>
              </div>
              <ul className="tags-list" role="list">
                {group.tags.map((tag) => (
                  <li className="tag-row" key={tag.name}>
                    <div className="tag-row__main">
                      <span className="tag-row__name">
                        <Icon name="i-tag" />
                        <span>{tag.name}</span>
                      </span>
                      <span className="tag-row__count">{plural(tag.count, "livre", "livres")}</span>
                      <span className="tag-row__actions">
                        <button
                          className="icon-btn"
                          type="button"
                          aria-label={`Renommer le tag ${tag.name}`}
                          onClick={() => {
                            setConfirmDelete(null);
                            setEditing({ from: tag.name, value: tag.name });
                          }}
                          disabled={busy !== null}
                        >
                          <Icon name="i-pencil" />
                        </button>
                        <button
                          className="icon-btn"
                          type="button"
                          aria-label={`Supprimer le tag ${tag.name}`}
                          onClick={() => {
                            setEditing(null);
                            setConfirmDelete(tag.name);
                          }}
                          disabled={busy !== null}
                        >
                          <Icon name="i-trash" />
                        </button>
                      </span>
                    </div>
                    {editing?.from === tag.name ? (
                      <form className="tag-row__edit" onSubmit={submitRename}>
                        <label className="sr-only" htmlFor={`tag-rename-${tag.name}`}>
                          Nouveau nom pour le tag {tag.name}
                        </label>
                        <input
                          className="input"
                          id={`tag-rename-${tag.name}`}
                          value={editing.value}
                          onChange={(event) => setEditing({ from: editing.from, value: event.target.value })}
                          autoFocus
                          maxLength={60}
                          disabled={busy !== null}
                        />
                        <button className="btn btn--primary btn--small" type="submit" disabled={busy !== null}>
                          Enregistrer
                        </button>
                        <button
                          className="btn btn--quiet btn--small"
                          type="button"
                          onClick={() => setEditing(null)}
                          disabled={busy !== null}
                        >
                          Annuler
                        </button>
                      </form>
                    ) : null}
                    {confirmDelete === tag.name ? (
                      <div className="tag-row__confirm" role="group" aria-label={`Supprimer le tag ${tag.name}`}>
                        <p>
                          Retirer le tag {tag.name} de {plural(totalForTag(tag.name), "livre", "livres")} ? Les livres
                          restent dans le carnet.
                        </p>
                        <div className="tag-row__confirm-actions">
                          <button
                            className="btn btn--danger btn--small"
                            type="button"
                            onClick={() => void apply(tag.name, null)}
                            disabled={busy !== null}
                          >
                            Supprimer le tag
                          </button>
                          <button
                            className="btn btn--quiet btn--small"
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            disabled={busy !== null}
                          >
                            Annuler
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </Modal>
  );
}
