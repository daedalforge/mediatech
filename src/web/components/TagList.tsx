interface TagListProps {
  readonly tags: readonly string[];
  readonly label?: string;
  /** Nombre de tags affichés au maximum ; le reste est résumé dans une pastille « +N ». */
  readonly max?: number;
}

export function TagList({ tags, label = "Tags", max }: TagListProps) {
  if (tags.length === 0) return null;
  const limit = max === undefined ? tags.length : Math.max(0, Math.floor(max));
  const visible = tags.slice(0, limit);
  const hidden = tags.length - visible.length;
  return (
    <ul className="tag-list" aria-label={label}>
      {visible.map((tag, index) => (
        <li className="tag" key={`${tag}-${index}`} title={tag}>
          <span className="tag__text">{tag}</span>
        </li>
      ))}
      {hidden > 0 ? (
        <li
          className="tag tag--more"
          title={tags.slice(visible.length).join(", ")}
          aria-label={`${hidden} autre${hidden > 1 ? "s" : ""} tag${hidden > 1 ? "s" : ""}`}
        >
          <span className="tag__text">+{hidden}</span>
        </li>
      ) : null}
    </ul>
  );
}
