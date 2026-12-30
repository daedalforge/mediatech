import { useCallback, useEffect, useRef, useState } from "react";
import { LIBRARY_ROLE_LABELS } from "../../domain/types.js";
import type { InvitationForUser, LibraryMembersResponse, LibrarySummary } from "../../shared/api.js";
import type { LibraryApi } from "../api.js";
import { monogram, plural, toErrorMessage } from "../format.js";
import { InvitationsPanel } from "./InvitationsPanel.js";

interface SettingsSharingPanelProps {
  readonly api: LibraryApi;
  readonly currentUserId: string;
  readonly libraries: readonly LibrarySummary[];
  readonly invitations: readonly InvitationForUser[];
  readonly invitationBusyId: string | null;
  readonly onAcceptInvitation: (invitation: InvitationForUser) => Promise<void>;
  readonly onDeclineInvitation: (invitation: InvitationForUser) => Promise<void>;
  readonly onOpenLibraryDetail: (libraryId: string) => void;
  readonly onNotify: (message: string, error?: boolean) => void;
}

/** Vue consolidée du partage : invitations reçues + membres et invitations en attente par bibliothèque. */
export function SettingsSharingPanel({
  api,
  currentUserId,
  libraries,
  invitations,
  invitationBusyId,
  onAcceptInvitation,
  onDeclineInvitation,
  onOpenLibraryDetail,
  onNotify,
}: SettingsSharingPanelProps) {
  const [data, setData] = useState<ReadonlyMap<string, LibraryMembersResponse>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const reqRef = useRef(0);
  const libraryKey = libraries.map((library) => library.id).join("|");

  const load = useCallback(async (): Promise<void> => {
    const seq = ++reqRef.current;
    setLoading(true);
    setLoadError("");
    try {
      const entries = await Promise.all(
        libraries.map(async (library) => [library.id, await api.listLibraryMembers(library.id)] as const),
      );
      if (seq !== reqRef.current) return;
      setData(new Map(entries));
    } catch (error) {
      if (seq !== reqRef.current) return;
      setLoadError(toErrorMessage(error, "Impossible de charger les membres."));
    } finally {
      if (seq === reqRef.current) setLoading(false);
    }
  }, [api, libraries]);

  useEffect(() => {
    void load();
  }, [libraryKey, load]);

  async function handleCancelPending(libraryId: string, invitationId: string, email: string): Promise<void> {
    if (busyId !== null) return;
    setBusyId(invitationId);
    try {
      await api.cancelInvitation(libraryId, invitationId);
      setData((current) => {
        const next = new Map(current);
        const existing = next.get(libraryId);
        if (existing) {
          next.set(libraryId, {
            ...existing,
            invitations: existing.invitations.filter((inv) => inv.id !== invitationId),
          });
        }
        return next;
      });
      onNotify(`Invitation à ${email} annulée.`);
    } catch (error) {
      onNotify(toErrorMessage(error, "Impossible d’annuler l’invitation."), true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="settings-panel__head">
        <div>
          <h2 className="settings-panel__title">Partage &amp; invitations</h2>
          <p className="settings-panel__desc">
            Qui a accès à quelle bibliothèque. Une invitation ne donne accès qu’après acceptation.
          </p>
        </div>
      </div>

      {invitations.length > 0 ? (
        <div className="settings-block">
          <InvitationsPanel
            invitations={invitations}
            busyId={invitationBusyId}
            onAccept={onAcceptInvitation}
            onDecline={onDeclineInvitation}
          />
        </div>
      ) : (
        <p className="settings-panel__desc">Aucune invitation reçue en attente.</p>
      )}

      {loading ? <p className="share-state">Chargement des membres…</p> : null}
      {loadError ? (
        <div className="error-summary" role="alert">
          <p>{loadError}</p>
          <button className="error-summary__link" type="button" onClick={() => void load()}>
            Réessayer
          </button>
        </div>
      ) : null}

      {!loading && !loadError ? (
        <div className="settings-tree-list">
          {libraries.map((library) => {
            const members = data.get(library.id);
            if (!members) return null;
            const owner = library.role === "owner";
            return (
              <section className="inline-panel-card settings-tree-lib" key={library.id}>
                <div className="settings-tree-lib__head">
                  <div>
                    <h3 className="settings-tree-lib__name">{library.name}</h3>
                    <span className="field__tag">
                      {plural(members.members.length, "membre", "membres")}
                      {members.invitations.length > 0
                        ? ` · ${plural(members.invitations.length, "invitation", "invitations")}`
                        : ""}
                    </span>
                  </div>
                  <button
                    className="btn btn--secondary btn--small"
                    type="button"
                    onClick={() => onOpenLibraryDetail(library.id)}
                  >
                    Ouvrir la fiche →
                  </button>
                </div>

                <ul className="member-list" role="list">
                  {members.members.map((member) => (
                    <li className="member-row" key={member.userId}>
                      <span className="member-row__avatar" aria-hidden="true">
                        {monogram(member.displayName)}
                      </span>
                      <div className="member-row__text">
                        <p className="member-row__name">
                          {member.displayName}
                          <span className="member-role">
                            {member.userId === currentUserId ? "Vous · " : ""}
                            {LIBRARY_ROLE_LABELS[member.role]}
                          </span>
                        </p>
                        <p className="member-row__detail">
                          {member.role === "owner"
                            ? "Gère les membres, le nom et la suppression."
                            : "Peut consulter, ajouter et modifier les livres."}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>

                {members.invitations.length > 0 ? (
                  <ul className="pending-list" role="list">
                    {members.invitations.map((invitation) => (
                      <li className="pending-row" key={invitation.id}>
                        <span className="pending-row__email">{invitation.email}</span>
                        <span className="pending-badge">En attente</span>
                        {owner ? (
                          <button
                            className="linklike linklike--danger"
                            type="button"
                            disabled={busyId !== null}
                            onClick={() =>
                              void handleCancelPending(library.id, invitation.id, invitation.email)
                            }
                          >
                            Annuler
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
