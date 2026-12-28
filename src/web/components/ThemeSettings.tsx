import { useId, useState, type FormEvent } from "react";
import {
  ACCENT_OPTIONS,
  MAX_CUSTOM_THEMES,
  MAX_THEME_NAME_LENGTH,
  useTheme,
  type CustomThemeInput,
} from "../theme-context.js";
import type { AccentId, BaseThemeId, CustomThemeDefinition, ThemeDefinition } from "../themes.js";
import { Icon } from "../icons.js";

type EditorState =
  | { readonly mode: "create" }
  | { readonly mode: "edit"; readonly themeId: string };

interface EditorDraft {
  readonly name: string;
  readonly baseId: BaseThemeId;
  readonly accentId: AccentId;
}

function draftFor(theme: CustomThemeDefinition): EditorDraft {
  return { name: theme.name, baseId: theme.baseId, accentId: theme.accentId };
}

function ThemeCard({
  theme,
  active,
  custom,
  onSelect,
  onEdit,
  onDelete,
}: {
  readonly theme: ThemeDefinition;
  readonly active: boolean;
  readonly custom: boolean;
  readonly onSelect: () => void;
  readonly onEdit?: (() => void) | undefined;
  readonly onDelete?: (() => void) | undefined;
}) {
  return (
    <article className={`theme-card${active ? " is-active" : ""}`}>
      <button
        className="theme-card__select"
        type="button"
        onClick={onSelect}
        aria-pressed={active}
      >
        <span className="theme-card__art" aria-hidden="true">
          <img src={theme.headerArt} alt="" />
        </span>
        <span className="theme-card__body">
          <span className="theme-card__name">{theme.name}</span>
          {" "}
          <span className="theme-card__tag">{theme.tag}</span>
          <span className="theme-card__swatches" aria-hidden="true">
            <i style={{ background: theme.tokens.accent }} />
            <i style={{ background: theme.tokens.brass }} />
            <i style={{ background: theme.tokens.surface }} />
          </span>
        </span>
        {active ? (
          <span className="theme-card__check" aria-hidden="true">
            <Icon name="i-check-circle" />
          </span>
        ) : null}
      </button>
      {custom && (onEdit || onDelete) ? (
        <div className="theme-card__tools">
          {onEdit ? (
            <button
              className="linklike linklike--small"
              type="button"
              onClick={onEdit}
              aria-label={`Modifier le thème ${theme.name}`}
            >
              Modifier
            </button>
          ) : null}
          {onDelete ? (
            <button
              className="linklike linklike--small linklike--danger"
              type="button"
              onClick={onDelete}
              aria-label={`Supprimer le thème ${theme.name}`}
            >
              Supprimer
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/** Choix du thème, création et gestion des thèmes personnels du compte. */
export function ThemeSettings() {
  const { preferences, themes, theme, selectTheme, createCustomTheme, updateCustomTheme, deleteCustomTheme } =
    useTheme();
  const nameId = useId();
  const baseName = useId();
  const accentId = useId();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [draft, setDraft] = useState<EditorDraft>({
    name: "",
    baseId: "clair",
    accentId: "encre",
  });
  const [error, setError] = useState("");

  function openCreate(): void {
    setEditor({ mode: "create" });
    setDraft({ name: "", baseId: "clair", accentId: "encre" });
    setError("");
  }

  function openEdit(id: string): void {
    const custom = preferences.customThemes.find((candidate) => candidate.id === id);
    if (!custom) return;
    setEditor({ mode: "edit", themeId: id });
    setDraft(draftFor(custom));
    setError("");
  }

  function closeEditor(): void {
    setEditor(null);
    setError("");
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const input: CustomThemeInput = {
      name: draft.name,
      baseId: draft.baseId,
      accentId: draft.accentId,
    };
    const trimmed = draft.name.trim();
    if (trimmed === "") {
      setError("Donnez un nom à votre thème.");
      return;
    }
    if (editor?.mode === "edit") {
      if (!updateCustomTheme(editor.themeId, input)) {
        setError("Ce nom est déjà utilisé par un autre thème.");
        return;
      }
    } else if (createCustomTheme(input) === null) {
      setError("Ce nom est déjà utilisé par un autre thème.");
      return;
    }
    closeEditor();
  }

  return (
    <div className="theme-settings">
      <div className="theme-settings__current">
        <span className="theme-settings__current-label">Thème actuel</span>
        <strong className="theme-settings__current-name">{theme.name}</strong>
        <span className="theme-settings__current-hint">Le thème suit ce compte.</span>
      </div>
      <div className="theme-grid theme-settings__grid" role="group" aria-label="Thèmes">
        {themes.map((candidate) => {
          const custom = !candidate.builtIn;
          return (
            <ThemeCard
              key={candidate.id}
              theme={candidate}
              active={candidate.id === theme.id}
              custom={custom}
              onSelect={() => selectTheme(candidate.id)}
              onEdit={custom ? () => openEdit(candidate.id) : undefined}
              onDelete={custom ? () => deleteCustomTheme(candidate.id) : undefined}
            />
          );
        })}
      </div>

      <div className="theme-settings__footer">
        <button
          className="btn btn--secondary btn--small"
          type="button"
          onClick={openCreate}
          disabled={preferences.customThemes.length >= MAX_CUSTOM_THEMES}
        >
          <Icon name="i-plus" />
          <span>Créer un thème</span>
        </button>
        <span className="theme-settings__count">
          {preferences.customThemes.length}/{MAX_CUSTOM_THEMES}
        </span>
      </div>

      {editor ? (
        <form className="theme-editor-inline" onSubmit={submit} noValidate>
          <h3 className="theme-editor-inline__title">
            {editor.mode === "edit" ? "Modifier le thème" : "Nouveau thème"}
          </h3>
          <div className="field">
            <label className="field__label" htmlFor={nameId}>
              Nom du thème
            </label>
            <input
              className="input"
              id={nameId}
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              maxLength={MAX_THEME_NAME_LENGTH}
              required
              data-autofocus
            />
          </div>
          <fieldset className="field">
            <legend className="field__label">Base</legend>
            <div className="theme-editor-inline__choices">
              {(["clair", "sombre"] as const).map((baseId) => (
                <label className="check-row" key={baseId}>
                  <input
                    type="radio"
                    name={baseName}
                    value={baseId}
                    checked={draft.baseId === baseId}
                    onChange={() => setDraft({ ...draft, baseId })}
                  />
                  <span>{baseId === "clair" ? "Clair" : "Sombre"}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="field">
            <label className="field__label" htmlFor={accentId}>
              Accent
            </label>
            <select
              className="input"
              id={accentId}
              value={draft.accentId}
              onChange={(event) =>
                setDraft({ ...draft, accentId: event.target.value as AccentId })
              }
            >
              {ACCENT_OPTIONS.map((accent) => (
                <option key={accent.id} value={accent.id}>
                  {accent.name}
                </option>
              ))}
            </select>
          </div>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="form-actions">
            <button className="btn btn--secondary" type="button" onClick={closeEditor}>
              Annuler
            </button>
            <button className="btn btn--primary" type="submit">
              {editor.mode === "edit" ? "Enregistrer" : "Créer le thème"}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
