import type { LoanView } from "../../domain/types.js";
import { formatFrShortDate } from "../format.js";
import { Icon } from "../icons.js";

type LoanBadgeData = Pick<
  LoanView,
  "direction" | "counterparty" | "dueOn" | "returnedOn" | "state"
>;

interface LoanBadgeProps {
  readonly loan: LoanBadgeData;
  /** Masque la date de retour pour les emplacements très compacts. */
  readonly showDue?: boolean;
}

function loanLabel(loan: LoanBadgeData, showDue: boolean): string {
  const direction =
    loan.direction === "lent"
      ? `Prêté à ${loan.counterparty}`
      : `Emprunté à ${loan.counterparty}`;
  const overdue = loan.state === "overdue" ? "En retard · " : "";
  if (loan.returnedOn !== null) {
    return `${overdue}${direction} · rendu le ${formatFrShortDate(loan.returnedOn)}`;
  }
  if (!showDue || loan.dueOn === null) return `${overdue}${direction}`;
  return loan.direction === "lent"
    ? `${overdue}${direction} · retour le ${formatFrShortDate(loan.dueOn)}`
    : `${overdue}${direction} · à rendre le ${formatFrShortDate(loan.dueOn)}`;
}

/** Résumé compact d'un prêt, partagé par les cartes, la liste et la fiche. */
export function LoanBadge({ loan, showDue = true }: LoanBadgeProps) {
  const label = loanLabel(loan, showDue);
  return (
    <span
      className={`loan-badge loan-badge--${loan.direction}${
        loan.state === "overdue" ? " is-overdue" : ""
      }${loan.state === "returned" ? " is-returned" : ""}`}
      title={label}
    >
      <Icon name="i-loan" />
      <span>{label}</span>
    </span>
  );
}
