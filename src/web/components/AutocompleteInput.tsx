import { useId, useState, type KeyboardEvent, type RefObject } from "react";
import { filterSuggestions } from "../form-suggestions.js";
import { SuggestionListbox, suggestionOptionId } from "./SuggestionListbox.js";

interface AutocompleteInputProps {
  readonly id: string;
  readonly name: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly suggestions: readonly string[];
  readonly inputRef?: RefObject<HTMLInputElement | null> | undefined;
  readonly className?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly maxLength?: number | undefined;
  readonly spellCheck?: boolean | undefined;
  readonly required?: boolean | undefined;
  readonly ariaRequired?: boolean | undefined;
  readonly ariaInvalid?: boolean | undefined;
  readonly ariaDescribedBy?: string | undefined;
  readonly dataAutofocus?: boolean | undefined;
  readonly showAllOnFocus?: boolean | undefined;
  readonly maxOptions?: number | undefined;
  readonly onBlur?: (() => void) | undefined;
}

/** Champ texte avec suggestions issues de la bibliothèque, pilotable au clavier. */
export function AutocompleteInput({
  id,
  name,
  value,
  onChange,
  suggestions,
  inputRef,
  className = "input",
  placeholder,
  maxLength,
  spellCheck = false,
  required,
  ariaRequired,
  ariaInvalid,
  ariaDescribedBy,
  dataAutofocus,
  showAllOnFocus = false,
  maxOptions = 8,
  onBlur,
}: AutocompleteInputProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const visible =
    open && (value.trim() !== "" || showAllOnFocus)
      ? filterSuggestions(suggestions, value).slice(0, maxOptions)
      : [];
  const items = visible.map((suggestion, index) => ({
    id: `${listId}-${index}`,
    label: suggestion,
    value: suggestion,
  }));
  const showList = items.length > 0;

  function pick(next: string): void {
    onChange(next);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (!showList) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => (current <= 0 ? items.length - 1 : current - 1));
    } else if (event.key === "Enter" && activeIndex >= 0) {
      const item = items[activeIndex];
      if (item) {
        event.preventDefault();
        pick(item.value);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  const activeItem = activeIndex >= 0 ? items[activeIndex] : undefined;

  return (
    <div className="suggestions-anchor">
      <input
        ref={inputRef}
        className={className}
        id={id}
        name={name}
        type="text"
        maxLength={maxLength}
        autoComplete="off"
        spellCheck={spellCheck}
        placeholder={placeholder}
        required={required}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={
          showList && activeItem ? suggestionOptionId(listId, activeIndex) : undefined
        }
        aria-required={ariaRequired}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        data-autofocus={dataAutofocus ? true : undefined}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setOpen(false);
          setActiveIndex(-1);
          onBlur?.();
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
  );
}
