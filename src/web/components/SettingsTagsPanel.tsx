import { useMemo, useState, type FormEvent } from "react";
import { normalizeTag } from "../../domain/library.js";
import type { Book } from "../../domain/types.js";
import { plural, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { SearchBox } from "./SearchBox.js";

interface SettingsTagsPanelProps {
  readonly books: readonly Book[];
  readonly onApply: (from: string, to: string | null) => Promise<void>;
  readonly onFilterTag: (tag: string) => void;
}

type TagActionState =
  | { readonly tag: string; readonly mode: "rename"; readonly value: string }
  | { readonly tag: string; readonly mode: "merge"; readonly target: string }
  | { readonly tag: string; readonly mode: "delete" };

/** Gestion fine des tags dans Réglages : filtrer, cliquer pour voir les livres, renommer, fusionner ou retirer. */
export function SettingsTagsPanel({ books, onApply, onFilterTag }: SettingsTagsPanelProps) {
  const [query, setQuery] = useState("");
  const [action, setAction] = useState<TagActionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ readonly error: boolean; readonly text: string } | null>(null);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const book of books) {
      for (const tag of book.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name, "fr"));
  }, [books]);

  const needle = normalizeTag(query);
  const visibleTags = useMemo(
    () => allTags.filter((tag) => needle === "" || tag.name.includes(needle)),
    [allTags, needle],
  );

  async function runApply(from: string, to: string | null): Promise<void> {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onApply(from, to);
      setAction(null);
      setFeedback({
        error: false,
        text:
          to === null
            ? `Le tag #${from} a été retiré des livres concernés.`
            : `Le tag #${from} a été remplacé par #${to}.`,
      });
    } catch (error) {
      setFeedback({
        error: true,
        text: toErrorMessage(error, "Le tag n’a pas pu être mis à jour."),
      });
    } finally {
      setBusy(false);
    }
  }

  function handleRenameSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!action || action.mode !== "rename") return;
    const next = normalizeTag(action.value);
    if (next === "") {
      setFeedback({ error: true, text: "Le nom du tag est obligatoire." });
      return;
    }
    if (next === action.tag) {
      setAction(null);
      return;
    }
    void runApply(action.tag, next);
  }

  function handleMergeSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!action || action.mode !== "merge" || action.target === "") return;
    void runApply(action.tag, action.target);
  }

  return (
    <div>
      <div className="settings-panel__head">
        <div>
          <h2 className="settings-panel__title">Tags ({allTags.length})</h2>
          <p className="settings-panel__desc">
            Communs à toutes vos bibliothèques. Renommez, fusionnez ou retirez un tag sans jamais
            supprimer de livre.
          </p>
        </div>
      </div>

      <SearchBox
        inputId="tag-search-input"
        formLabel="Filtrer les tags"
        label="Filtrer les tags"
        placeholder="Filtrer les tags…"
        value={query}
        onChange={setQuery}
        className="search--unified settings-tag-search"
      />

      {feedback ? (
        <p className={feedback.error ? "field__message is-error" : "field__message"} role="alert">
          {feedback.text}
        </p>
      ) : null}

      {allTags.length === 0 ? (
        <p className="settings-panel__desc">Aucun tag pour l’instant. Ajoutez-en depuis la fiche d’un livre.</p>
      ) : visibleTags.length === 0 ? (
        <p className="settings-panel__desc">Aucun tag ne correspond à votre filtre.</p>
      ) : (
        <ul className="tags-list" role="list">
          {visibleTags.map((tag) => {
            const otherTags = allTags.filter((candidate) => candidate.name !== tag.name);
            const currentAction = action?.tag === tag.name ? action : null;
            return (
              <li className="tag-row" key={tag.name}>
                <div className="tag-row__main">
                  <button
                    className="tag-filter-pill"
                    type="button"
                    onClick={() => onFilterTag(tag.name)}
                  >
                    <Icon name="i-tag" />
                    <span className="sr-only">Voir les livres avec le tag</span>{" "}
                    <span>#{tag.name}</span>
                  </button>
                  <span className="tag-row__count">{plural(tag.count, "livre", "livres")}</span>
                  <div className="tag-row__actions">
                    <button
                      className="btn btn--quiet btn--small"
                      type="button"
                      disabled={busy}
                      aria-label={`Renommer le tag ${tag.name}`}
                      onClick={() => setAction({ tag: tag.name, mode: "rename", value: tag.name })}
                    >
                      Renommer
                    </button>
                    {otherTags.length > 0 ? (
                      <button
                        className="btn btn--quiet btn--small"
                        type="button"
                        disabled={busy}
                        aria-label={`Fusionner le tag ${tag.name}`}
                        onClick={() =>
                          setAction({ tag: tag.name, mode: "merge", target: otherTags[0]!.name })
                        }
                      >
                        Fusionner
                      </button>
                    ) : null}
                    <button
                      className="btn btn--quiet btn--small library-card__danger"
                      type="button"
                      disabled={busy}
                      aria-label={`Supprimer le tag ${tag.name}`}
                      onClick={() => setAction({ tag: tag.name, mode: "delete" })}
                    >
                      Supprimer
                    </button>
                  </div>
                </div>

                {currentAction?.mode === "rename" ? (
                  <form className="settings-inline-row settings-inline-row--sub" onSubmit={handleRenameSubmit}>
                    <label className="sr-only" htmlFor={`tag-rename-${tag.name}`}>
                      Nouveau nom pour le tag {tag.name}
                    </label>
                    <input
                      className="input"
                      id={`tag-rename-${tag.name}`}
                      value={currentAction.value}
                      maxLength={60}
                      disabled={busy}
                      autoFocus
                      onChange={(event) =>
                        setAction({ tag: tag.name, mode: "rename", value: event.target.value })
                      }
                    />
                    <button className="btn btn--primary btn--small" type="submit" disabled={busy}>
                      Enregistrer
                    </button>
                    <button
                      className="btn btn--quiet btn--small"
                      type="button"
                      disabled={busy}
                      onClick={() => setAction(null)}
                    >
                      Annuler
                    </button>
                  </form>
                ) : null}

                {currentAction?.mode === "merge" ? (
                  <form className="settings-inline-row settings-inline-row--sub" onSubmit={handleMergeSubmit}>
                    <label className="field__tag" htmlFor={`tag-merge-${tag.name}`}>
                      Fusionner #{tag.name} vers :
                    </label>
                    <select
                      className="input"
                      id={`tag-merge-${tag.name}`}
                      value={currentAction.target}
                      disabled={busy}
                      onChange={(event) =>
                        setAction({ tag: tag.name, mode: "merge", target: event.target.value })
                      }
                    >
                      {otherTags.map((candidate) => (
                        <option key={candidate.name} value={candidate.name}>
                          #{candidate.name} ({candidate.count})
                        </option>
                      ))}
                    </select>
                    <button className="btn btn--primary btn--small" type="submit" disabled={busy}>
                      Fusionner
                    </button>
                    <button
                      className="btn btn--quiet btn--small"
                      type="button"
                      disabled={busy}
                      onClick={() => setAction(null)}
                    >
                      Annuler
                    </button>
                  </form>
                ) : null}

                {currentAction?.mode === "delete" ? (
                  <div className="confirm-inline" role="alert">
                    <p>
                      Retirer #{tag.name} de {plural(tag.count, "livre", "livres")} ? Les livres
                      restent dans le carnet.
                    </p>
                    <div className="settings-panel__actions">
                      <button
                        className="btn btn--quiet btn--small"
                        type="button"
                        disabled={busy}
                        onClick={() => setAction(null)}
                      >
                        Annuler
                      </button>
                      <button
                        className="btn btn--danger btn--small"
                        type="button"
                        disabled={busy}
                        onClick={() => void runApply(tag.name, null)}
                      >
                        Supprimer le tag
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
