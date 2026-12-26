import type { Rating } from "../../domain/types.js";
import { Icon } from "../icons.js";

interface RatingStarsProps {
  readonly rating: Rating | null;
  readonly className?: string;
}

export function RatingStars({ rating, className = "" }: RatingStarsProps) {
  if (rating === null) {
    return <span className={`rating-display rating-display--empty ${className}`.trim()}>Non noté</span>;
  }
  return (
    <span
      className={`rating-display ${className}`.trim()}
      role="img"
      aria-label={`${rating} étoile${rating > 1 ? "s" : ""} sur 5`}
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <Icon
          key={value}
          name="i-star"
          className={`rating-display__star${value <= rating ? " is-on" : ""}`}
        />
      ))}
    </span>
  );
}
