import type { ReactNode } from "react";
import { Icon, type IconName } from "../icons.js";

interface EmptyStateProps {
  readonly icon: IconName;
  readonly title: string;
  readonly text: string;
  readonly actions?: ReactNode;
  readonly variant?: "default" | "library";
}

export function EmptyState({ icon, title, text, actions, variant = "default" }: EmptyStateProps) {
  return (
    <div className={`empty${variant === "library" ? " empty--library" : ""}`}>
      <span className="empty__icon" aria-hidden="true">
        <Icon name={icon} className="icon icon--empty" />
      </span>
      <h2 className="empty__title">{title}</h2>
      <p className="empty__text">{text}</p>
      {actions ? <div className="empty__actions">{actions}</div> : null}
    </div>
  );
}
