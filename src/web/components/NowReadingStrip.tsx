import { useState } from "react";
import type { Book, ReadingStatus } from "../../domain/types.js";
import { plural, quote } from "../format.js";
import { Cover } from "./Cover.js";

interface NowReadingStripProps {
  readonly books: readonly Book[];
  readonly onOpen: (id: string, trigger: HTMLElement) => void;
  readonly onFinish: (id: string, status: ReadingStatus) => Promise<void>;
}

/**
 * Bandeau compact « En ce moment » : met en avant les lectures en cours avec un
 * passage en « Lu » en un clic. Sur mobile, défile horizontalement sans pousser la liste.
 */
export function NowReadingStrip({ books, onOpen, onFinish }: NowReadingStripProps) {
  const [finishingId, setFinishingId] = useState<string | null>(null);

  if (books.length === 0) return null;

  async function handleFinish(bookId: string): Promise<void> {
    if (finishingId !== null) return;
    setFinishingId(bookId);
    try {
      await onFinish(bookId, "read");
    } finally {
      setFinishingId(null);
    }
  }

  return (
    <section className="now-section" aria-labelledby="now-reading-heading">
      <div className="now-head">
        <h2 className="now-head__title" id="now-reading-heading">
          <span className="now-head__dot" aria-hidden="true" />
          <span>En ce moment</span>
        </h2>
        <span className="now-head__meta">{plural(books.length, "en cours", "en cours")}</span>
      </div>
      <ul className="now-strip" role="list">
        {books.map((book) => {
          const busy = finishingId === book.id;
          return (
            <li className="now-card" key={book.id}>
              <button
                className="now-card__open"
                type="button"
                onClick={(event) => onOpen(book.id, event.currentTarget)}
                aria-haspopup="dialog"
                data-drawer-trigger=""
              >
                <span className="now-card__cover" aria-hidden="true">
                  <Cover book={book} variant="card" />
                </span>
                <span className="now-card__text">
                  <span className="sr-only">Ouvrir la fiche de</span>{" "}
                  <span className="now-card__title">{book.title}</span>
                  {book.author ? <>{" "}<span className="now-card__author">{book.author}</span></> : null}
                </span>
              </button>
              <div className="now-card__actions">
                <button
                  className="now-card__finish"
                  type="button"
                  disabled={busy}
                  aria-busy={busy}
                  onClick={() => void handleFinish(book.id)}
                >
                  {busy ? (
                    "…"
                  ) : (
                    <>
                      Terminé <span aria-hidden="true">✓</span>
                      <span className="sr-only"> — Marquer {quote(book.title)} comme lu</span>
                    </>
                  )}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
