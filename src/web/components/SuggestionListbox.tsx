export interface SuggestionItem {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly create?: boolean;
}

interface SuggestionListboxProps {
  readonly id: string;
  readonly items: readonly SuggestionItem[];
  readonly activeIndex: number;
  readonly onPick: (value: string) => void;
}

function optionId(listId: string, index: number): string {
  return `${listId}-option-${index}`;
}

/** Liste de suggestions accessible, partagée par les champs texte et les tags. */
export function SuggestionListbox({
  id,
  items,
  activeIndex,
  onPick,
}: SuggestionListboxProps) {
  return (
    <ul className="suggestions" id={id} role="listbox">
      {items.map((item, index) => (
        <li
          key={item.id}
          id={optionId(id, index)}
          className={`suggestions__option${index === activeIndex ? " is-active" : ""}${
            item.create ? " suggestions__option--create" : ""
          }`}
          role="option"
          aria-selected={index === activeIndex}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(item.value)}
        >
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export function suggestionOptionId(listId: string, index: number): string {
  return optionId(listId, index);
}
