import { useRef } from "react";
import { Icon } from "../icons.js";

interface SearchBoxProps {
  readonly inputId: string;
  readonly formLabel: string;
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly ariaControls?: string;
  readonly className?: string;
}

/** Champ de recherche global partagé par la barre desktop et la feuille mobile. */
export function SearchBox({
  inputId,
  formLabel,
  label,
  placeholder,
  value,
  onChange,
  ariaControls,
  className = "",
}: SearchBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <form
      className={`search${className ? ` ${className}` : ""}`}
      role="search"
      aria-label={formLabel}
      onSubmit={(event) => event.preventDefault()}
    >
      <label className="sr-only" htmlFor={inputId}>
        {label}
      </label>
      <Icon name="i-search" className="icon search__icon" />
      <input
        ref={inputRef}
        className="search__input"
        id={inputId}
        name="q"
        type="search"
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        aria-controls={ariaControls}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button
          className="search__clear"
          type="button"
          aria-label="Effacer la recherche"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          <Icon name="i-x" />
        </button>
      ) : null}
    </form>
  );
}
