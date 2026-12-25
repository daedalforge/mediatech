import { BOOK_TYPE_LABELS, READING_STATUS_LABELS, type Book } from "../../domain/types.js";
import { statusKey } from "../format.js";
import { Icon, statusIconName } from "../icons.js";
import { Cover } from "./Cover.js";
import { TagList } from "./TagList.js";

interface BookCardProps {
  readonly book: Book;
  readonly onOpen: (id: string) => void;
}

export function BookCard({ book, onOpen }: BookCardProps) {
  const label = `Ouvrir la fiche de ${book.title}${book.author ? `, de ${book.author}` : ""}`;
  return (
    <li className="book-item">
      <Cover book={book} variant="card" />
      <div className="book-main">
        <h2 className="book-title">{book.title}</h2>
        <p className="book-meta">
          {book.author ? (
            <>
              <span className="meta__author">{book.author}</span>
              <span className="meta__dot" aria-hidden="true">·</span>
            </>
          ) : null}
          <span className="meta__type">{BOOK_TYPE_LABELS[book.type]}</span>
        </p>
        {book.tags.length > 0 ? (
          <div className="book-tags">
            <TagList tags={book.tags} />
          </div>
        ) : null}
      </div>
      <span className={`status-tag status-tag--${statusKey(book.status)}`}>
        <Icon name={statusIconName(book.status)} />
        <span>{READING_STATUS_LABELS[book.status]}</span>
      </span>
      <button
        className="row-hit"
        type="button"
        onClick={() => onOpen(book.id)}
        aria-haspopup="dialog"
        aria-label={label}
      />
    </li>
  );
}
