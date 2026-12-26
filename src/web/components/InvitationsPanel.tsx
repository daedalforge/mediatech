import type { InvitationForUser } from "../../shared/api.js";
import { quote } from "../format.js";
import { Icon } from "../icons.js";

interface InvitationsPanelProps {
  readonly invitations: readonly InvitationForUser[];
  readonly busyId: string | null;
  readonly onAccept: (invitation: InvitationForUser) => Promise<void>;
  readonly onDecline: (invitation: InvitationForUser) => Promise<void>;
}

export function InvitationsPanel({
  invitations,
  busyId,
  onAccept,
  onDecline,
}: InvitationsPanelProps) {
  if (invitations.length === 0) return null;
  return (
    <section className="invitations" aria-labelledby="invitations-title">
      <div className="invitations__head">
        <span className="invitations__icon" aria-hidden="true">
          <Icon name="i-users" />
        </span>
        <div>
          <h2 className="invitations__title" id="invitations-title">Invitations en attente</h2>
          <p className="invitations__hint">
            Accepter une invitation ajoute la bibliothèque à votre carnet. Votre suivi de lecture y restera personnel.
          </p>
        </div>
      </div>
      <ul className="invitations__list" role="list">
        {invitations.map((invitation) => {
          const busy = busyId === invitation.id;
          return (
            <li className="invitation-row" key={invitation.id}>
              <p className="invitation-row__text">
                <strong>{invitation.ownerName}</strong> vous invite à rejoindre la bibliothèque{" "}
                {quote(invitation.libraryName)}.
              </p>
              <div className="invitation-row__actions">
                <button
                  className="btn btn--primary btn--small"
                  type="button"
                  onClick={() => void onAccept(invitation)}
                  disabled={busyId !== null}
                  aria-busy={busy}
                  aria-label={`Accepter l’invitation à la bibliothèque ${quote(invitation.libraryName)}`}
                >
                  Accepter
                </button>
                <button
                  className="btn btn--quiet btn--small"
                  type="button"
                  onClick={() => void onDecline(invitation)}
                  disabled={busyId !== null}
                  aria-label={`Refuser l’invitation à la bibliothèque ${quote(invitation.libraryName)}`}
                >
                  Refuser
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
