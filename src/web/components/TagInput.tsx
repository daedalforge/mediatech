import { useId, useState, type KeyboardEvent } from "react";
import { normalizeTags } from "../../domain/library.js";
import { filterSuggestions, foldSuggestionText, hasExactSuggestion } from "../form-suggestions.js";
import { Icon } from "../icons.js";
import { SuggestionListbox, suggestionOptionId, type SuggestionItem } from "./SuggestionListbox.js";

interface TagInputProps {
  readonly id: string;
  readonly name: string;
  readonly tags: readonly string[];
  readonly onChange: (tags: readonly string[]) => void;
  readonly suggestions: readonly string[];
  readonly disabled?: boolean | undefined;
  readonly ariaDescribedBy?: string | undefined;
}

const MAX_VISIBLE_SUGGESTIONS = 20;

/** Saisie de tags en puces : choisit un tag existant ou en crée un nouveau. */
export function TagInput({
  id,
  name,
  tags,
  onChange,
  suggestions,
  disabled = false,
  ariaDescribedBy,
}: TagInputProps) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const selectedKeys = new Set(tags.map(foldSuggestionText));
  const available = filterSuggestions(suggestions, query)
    .filter((tag) => !selectedKeys.has(foldSuggestionText(tag)))
    .slice(0, MAX_VISIBLE_SUGGESTIONS);
  const queryKey = foldSuggestionText(query);
  const canCreate =
    query.trim() !== "" &&
    !hasExactSuggestion(suggestions, query) &&
    !selectedKeys.has(queryKey);
  const items: SuggestionItem[] = [
    ...available.map((tag, index) => ({
      id: `${listId}-${index}`,
      label: tag,
      value: tag,
    })),
    ...(canCreate
      ? [{ id: `${listId}-create`, label: `Ajouter « ${query.trim()} »`, value: query.trim(), create: true }]
      : []),
  ];
  const showList = open && items.length > 0;

  function commit(raw: string): void {
    const next = normalizeTags([...tags, raw]);
    if (next.length !== tags.length) onChange(next);
  }

  function pick(value: string): void {
    commit(value);
    setQuery("");
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleChange(value: string): void {
    if (value.includes(",")) {
      const parts = value.split(",");
      const remainder = parts.pop() ?? "";
      const complete = parts.filter((part) => part.trim() !== "");
      if (complete.length > 0) onChange(normalizeTags([...tags, ...complete]));
      setQuery(remainder);
    } else {
      setQuery(value);
    }
    setOpen(true);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "ArrowDown" && showList) {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % items.length);
    } else if (event.key === "ArrowUp" && showList) {
      event.preventDefault();
      setActiveIndex((current) => (current <= 0 ? items.length - 1 : current - 1));
    } else if (event.key === "Enter" && query.trim() !== "") {
      event.preventDefault();
      const active = activeIndex >= 0 ? items[activeIndex] : undefined;
      if (active && showList) pick(active.value);
      else {
        commit(query);
        setQuery("");
        setOpen(false);
        setActiveIndex(-1);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === "Backspace" && query === "" && tags.length > 0) {
      event.preventDefault();
      onChange(tags.slice(0, -1));
    }
  }

  const activeItem = activeIndex >= 0 ? items[activeIndex] : undefined;

  return (
    <div className="tag-input">
      {tags.length > 0 ? (
        <ul className="tag-input__chips" aria-label="Tags sélectionnés">
          {tags.map((tag) => (
            <li className="tag tag-chip" key={tag}>
              <span className="tag__text">{tag}</span>
              <button
                className="tag-chip__remove"
                type="button"
                aria-label={`Retirer le tag ${tag}`}
                onClick={() => onChange(tags.filter((current) => current !== tag))}
                disabled={disabled}
              >
                <Icon name="i-x" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="suggestions-anchor">
        <input
          className="input"
          id={id}
          name={name}
          type="text"
          maxLength={80}
          autoComplete="off"
          placeholder="Choisir ou saisir un tag"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={showList ? listId : undefined}
          aria-activedescendant={
            showList && activeItem ? suggestionOptionId(listId, activeIndex) : undefined
          }
          aria-describedby={ariaDescribedBy}
          value={query}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (query.trim() !== "") {
              commit(query);
              setQuery("");
            }
            setOpen(false);
            setActiveIndex(-1);
          }}
        />
        {showList ? (
          <SuggestionListbox
            id={listId}
            items={items}
            activeIndex={activeIndex}
            onPick={pick}
          />
        ) : null}
      </div>
    </div>
  );
}
