import { BOOK_TYPE_LABELS, READING_STATUS_LABELS, type Book } from "../../domain/types.js";
import { statusKey } from "../format.js";
import { Icon, statusIconName } from "../icons.js";
import { Cover } from "./Cover.js";
import { RatingStars } from "./RatingStars.js";
import { TagList } from "./TagList.js";

interface BookCardProps {
  readonly book: Book;
  readonly locationLabel: string | null;
  readonly onOpen: (id: string) => void;
}

function BookLocation({ label }: { readonly label: string | null }) {
  return (
    <p
      className={label === null ? "book-location book-location--empty" : "book-location"}
      title={label ?? undefined}
    >
      <Icon name="i-pin" />
      <span>{label ?? "Non rangé"}</span>
    </p>
  );
}

export function BookCard({ book, locationLabel, onOpen }: BookCardProps) {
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
        <BookLocation label={locationLabel} />
        {book.tags.length > 0 ? (
          <div className="book-tags">
            <TagList tags={book.tags} />
          </div>
        ) : null}
      </div>
      <div className="book-card__footer">
        <span className={`status-tag status-tag--${statusKey(book.status)}`}>
          <Icon name={statusIconName(book.status)} />
          <span>{READING_STATUS_LABELS[book.status]}</span>
        </span>
        {book.rating !== null ? (
          <RatingStars rating={book.rating} className="book-card__rating" />
        ) : null}
      </div>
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
