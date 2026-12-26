import {
  BOOK_TYPE_LABELS,
  READING_STATUS_LABELS,
  type Book,
} from "../../domain/types.js";
import { formatFrShortDate, statusKey } from "../format.js";
import {
  sortHeaderAria,
  toggleHeaderSort,
  type BookSort,
  type SortHeaderKind,
} from "../list-query.js";
import { Icon, statusIconName } from "../icons.js";
import { Cover } from "./Cover.js";
import { RatingStars } from "./RatingStars.js";

interface BookTableProps {
  readonly books: readonly Book[];
  readonly locationLabels: ReadonlyMap<string, string>;
  readonly sort: BookSort;
  readonly onSort: (sort: BookSort) => void;
  readonly onOpen: (id: string) => void;
}

interface SortHeaderProps {
  readonly kind: SortHeaderKind;
  readonly label: string;
  readonly sortLabel: string;
  readonly sort: BookSort;
  readonly onSort: (sort: BookSort) => void;
}

function SortHeader({ kind, label, sortLabel, sort, onSort }: SortHeaderProps) {
  const ariaSort = sortHeaderAria(sort, kind);
  const icon =
    ariaSort === "ascending"
      ? "i-arrow-up"
      : ariaSort === "descending"
        ? "i-arrow-down"
        : "i-arrow-up-down";
  return (
    <th scope="col" className={`col-${kind}`} aria-sort={ariaSort}>
      <button
        className="table-sort"
        type="button"
        onClick={() => onSort(toggleHeaderSort(sort, kind))}
        aria-label={`${label} — ${sortLabel}`}
      >
        {label}
        <Icon name={icon} />
      </button>
    </th>
  );
}

export function BookTable({ books, locationLabels, sort, onSort, onOpen }: BookTableProps) {
  return (
    <div className="book-table-wrap" role="region" aria-label="Liste des livres" tabIndex={0}>
      <table className="book-table">
        <caption className="sr-only">Liste des livres de la bibliothèque</caption>
        <thead>
          <tr>
            <SortHeader kind="title" label="Livre" sortLabel="Trier par titre" sort={sort} onSort={onSort} />
            <SortHeader kind="type" label="Type" sortLabel="Trier par type" sort={sort} onSort={onSort} />
            <th scope="col" className="col-status">Statut</th>
            <SortHeader kind="rating" label="Note" sortLabel="Trier par note" sort={sort} onSort={onSort} />
            <SortHeader kind="location" label="Emplacement" sortLabel="Trier par emplacement" sort={sort} onSort={onSort} />
            <SortHeader kind="added" label="Ajouté" sortLabel="Trier par date d’ajout" sort={sort} onSort={onSort} />
          </tr>
        </thead>
        <tbody>
          {books.map((book) => {
            const locationLabel =
              book.locationId === null ? null : (locationLabels.get(book.locationId) ?? null);
            return (
              <tr key={book.id}>
                <td className="col-book">
                  <button
                    className="table-book"
                    type="button"
                    onClick={() => onOpen(book.id)}
                    aria-haspopup="dialog"
                  >
                    <span className="sr-only">Ouvrir la fiche de </span>
                    <span className="table-book__cover">
                      <Cover book={book} variant="card" />
                    </span>
                    <span className="table-book__text">
                      <span className="table-book__title">{book.title}</span>
                      {book.author ? <span className="table-book__author">{book.author}</span> : null}
                      {book.tags.length > 0 ? (
                        <span className="table-book__tags">
                          {book.tags.slice(0, 3).map((tag) => (
                            <span key={tag}>#{tag}</span>
                          ))}
                          {book.tags.length > 3 ? <span>+{book.tags.length - 3}</span> : null}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </td>
                <td className="col-type">
                  <span className="table-meta">{BOOK_TYPE_LABELS[book.type]}</span>
                </td>
                <td className="col-status">
                  <span className={`status-tag status-tag--${statusKey(book.status)}`}>
                    <Icon name={statusIconName(book.status)} />
                    <span>{READING_STATUS_LABELS[book.status]}</span>
                  </span>
                </td>
                <td className="col-rating">
                  <RatingStars rating={book.rating} />
                </td>
                <td className="col-location">
                  <span
                    className={locationLabel === null ? "table-location table-location--empty" : "table-location"}
                    title={locationLabel ?? undefined}
                  >
                    {locationLabel ?? "Non rangé"}
                  </span>
                </td>
                <td className="col-added">
                  <span className="table-date">{formatFrShortDate(book.addedOn)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
