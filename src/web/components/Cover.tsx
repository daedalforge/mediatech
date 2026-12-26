import { useEffect, useState, type CSSProperties } from "react";
import { BOOK_TYPE_LABELS } from "../../domain/types.js";
import { coverPalette, monogram, type CoverBook } from "../format.js";

type CoverStyle = CSSProperties & {
  "--cover-bg": string;
  "--cover-fg": string;
  "--cover-accent": string;
};

interface CoverProps {
  readonly book: CoverBook;
  readonly variant: "card" | "large";
  readonly onError?: () => void;
}

export function Cover({ book, variant, onError }: CoverProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [book.cover]);
  const palette = coverPalette(book);
  const style: CoverStyle = {
    "--cover-bg": palette.bg,
    "--cover-fg": palette.fg,
    "--cover-accent": palette.accent,
  };

  if (book.cover && !failed) {
    return (
      <span className={`cover cover--${variant} cover--image`} aria-hidden="true">
        <img
          className="cover__img"
          src={book.cover}
          alt=""
          loading={variant === "card" ? "lazy" : "eager"}
          onError={() => {
            setFailed(true);
            onError?.();
          }}
        />
      </span>
    );
  }

  if (variant === "card") {
    return (
      <span className="cover cover--card" style={style} aria-hidden="true">
        <span className="cover__mono">{monogram(book.title)}</span>
      </span>
    );
  }

  return (
    <span className="cover cover--large" style={style} aria-hidden="true">
      <span className="cover__type">{BOOK_TYPE_LABELS[book.type]}</span>
      <span className="cover__rule" />
      <span className="cover__title">{book.title}</span>
      {book.author ? <span className="cover__author">{book.author}</span> : null}
    </span>
  );
}
