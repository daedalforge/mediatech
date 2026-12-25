interface TagListProps {
  readonly tags: readonly string[];
  readonly label?: string;
}

export function TagList({ tags, label = "Tags" }: TagListProps) {
  if (tags.length === 0) return null;
  return (
    <ul className="tag-list" aria-label={label}>
      {tags.map((tag, index) => (
        <li className="tag" key={`${tag}-${index}`}>{tag}</li>
      ))}
    </ul>
  );
}
