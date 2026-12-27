import type { Book, LoanView, ReadingStatus } from "../../domain/types.js";
import { Icon } from "../icons.js";
import { Cover } from "./Cover.js";
import { LoanBadge } from "./LoanBadge.js";
import { StatusSelect } from "./StatusSelect.js";

interface MobileBookListProps {
  readonly books: readonly Book[];
  readonly loans: ReadonlyMap<string, LoanView>;
  readonly onOpen: (id: string, trigger: HTMLElement) => void;
  readonly onStatusChange: (id: string, status: ReadingStatus) => Promise<void>;
}

/** Lignes compactes de la liste mobile : couverture, titre, auteur, note et statut. */
export function MobileBookList({ books, loans, onOpen, onStatusChange }: MobileBookListProps) {
  return (
    <ul className="mobile-book-list" role="list">
      {books.map((book) => (
        <li className="mobile-book-item" key={book.id}>
          <button
            className="mobile-book-link"
            type="button"
            onClick={(event) => onOpen(book.id, event.currentTarget)}
            aria-haspopup="dialog"
            data-drawer-trigger=""
          >
            <span className="sr-only">Ouvrir la fiche de </span>
            {" "}
            <span className="mobile-book-link__cover">
              <Cover book={book} variant="card" />
            </span>
            <span className="mobile-book-link__text">
              <span className="mobile-book-link__title">{book.title}</span>
              {" "}
              <span className="mobile-book-link__meta">
                {book.author ? (
                  <span className="mobile-book-link__author">{book.author}</span>
                ) : null}
                {book.rating !== null ? (
                  <>
                    {" "}
                    <span
                      className="mobile-book-link__rating"
                      role="img"
                      aria-label={`Note : ${book.rating} sur 5`}
                    >
                      <Icon name="i-star" />
                      {book.rating}
                    </span>
                  </>
                ) : null}
              </span>
              {loans.get(book.id) ? (
                <span className="mobile-book-link__loan">
                  <LoanBadge loan={loans.get(book.id)!} showDue={false} />
                </span>
              ) : null}
            </span>
          </button>
          <StatusSelect
            title={book.title}
            status={book.status}
            onChange={(status) => onStatusChange(book.id, status)}
          />
        </li>
      ))}
    </ul>
  );
}
