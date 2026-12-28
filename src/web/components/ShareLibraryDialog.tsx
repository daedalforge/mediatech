import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LIBRARY_ROLE_LABELS } from "../../domain/types.js";
import type { LibraryMember, LibraryMembersResponse, LibrarySummary } from "../../shared/api.js";
import type { LibraryApi } from "../api.js";
import { monogram, quote, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";

interface ShareLibraryDialogProps {
  readonly open: boolean;
  readonly library: LibrarySummary | null;
  readonly currentUserId: string;
  readonly api: LibraryApi;
  readonly onClose: () => void;
  readonly onLeave: (libraryId: string) => Promise<void>;
  readonly onNotify: (message: string) => void;
}

type LoadState = "loading" | "ready" | "error";

interface ShareFeedback {
  readonly error: boolean;
  readonly text: string;
  readonly scope: "invite" | "action";
}

export function ShareLibraryDialog({
  open,
  library,
  currentUserId,
  api,
  onClose,
  onLeave,
  onNotify,
}: ShareLibraryDialogProps) {
  const [data, setData] = useState<LibraryMembersResponse | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const [email, setEmail] = useState("");
  const [feedback, setFeedback] = useState<ShareFeedback | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<LibraryMember | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const libraryId = library?.id ?? null;
  const request = useRef(0);
  const emailRef = useRef<HTMLInputElement>(null);

  const load = useCallback(
    async (libraryId: string): Promise<void> => {
      const current = ++request.current;
      setLoadState("loading");
      setLoadError("");
      try {
        const loaded = await api.listLibraryMembers(libraryId);
        if (current !== request.current) return;
        setData(loaded);
        setLoadState("ready");
      } catch (error) {
        if (current !== request.current) return;
        setLoadError(toErrorMessage(error, "Impossible de charger les membres."));
        setLoadState("error");
      }
    },
    [api],
  );

  useEffect(() => {
    if (!open || !libraryId) return;
    setData(null);
    setLoadState("loading");
    setLoadError("");
    setEmail("");
    setFeedback(null);
    setBusy(null);
    setPendingRemoval(null);
    setConfirmLeave(false);
    void load(libraryId);
    return () => {
      request.current += 1;
    };
  }, [open, libraryId, load]);

  const isOwner = library?.role === "owner";

  async function refresh(): Promise<void> {
    if (!library) return;
    await load(library.id);
  }

  async function handleInvite(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!library || busy) return;
    const trimmed = email.trim().toLowerCase();
    if (trimmed === "") {
      setFeedback({ error: true, text: "Indiquez une adresse e-mail.", scope: "invite" });
      emailRef.current?.focus();
      return;
    }
    setBusy("invite");
    setFeedback(null);
    try {
      await api.inviteMember(library.id, { email: trimmed });
      setEmail("");
      setFeedback({ error: false, text: `Invitation envoyée à ${trimmed}.`, scope: "invite" });
      await refresh();
    } catch (error) {
      setFeedback({ error: true, text: toErrorMessage(error, "L’invitation a échoué."), scope: "invite" });
    } finally {
      setBusy(null);
    }
  }

  async function handleCancelInvitation(invitationId: string, invitedEmail: string): Promise<void> {
    if (!library || busy) return;
    setBusy(`invitation:${invitationId}`);
    setFeedback(null);
    try {
      await api.cancelInvitation(library.id, invitationId);
      onNotify(`L’invitation de ${invitedEmail} a été annulée.`);
      await refresh();
    } catch (error) {
      setFeedback({ error: true, text: toErrorMessage(error, "L’annulation a échoué."), scope: "action" });
    } finally {
      setBusy(null);
    }
  }

  async function handleRemoveMember(member: LibraryMember): Promise<void> {
    if (!library || busy) return;
    setBusy(`member:${member.userId}`);
    setFeedback(null);
    try {
      await api.removeMember(library.id, member.userId);
      setPendingRemoval(null);
      onNotify(`${member.displayName} a été retiré de la bibliothèque.`);
      await refresh();
    } catch (error) {
      setFeedback({ error: true, text: toErrorMessage(error, "Le retrait a échoué."), scope: "action" });
    } finally {
      setBusy(null);
    }
  }

  async function handleLeave(): Promise<void> {
    if (!library || busy) return;
    setBusy("leave");
    setFeedback(null);
    try {
      await onLeave(library.id);
    } catch (error) {
      setFeedback({ error: true, text: toErrorMessage(error, "Impossible de quitter la bibliothèque."), scope: "action" });
    } finally {
      setBusy(null);
    }
  }

  const title = library
    ? isOwner
      ? `Partager ${quote(library.name)}`
      : `Membres de ${quote(library.name)}`
    : "Partager la bibliothèque";

  const memberRow = (member: LibraryMember) => {
    const isCurrent = member.userId === currentUserId;
    const removable = isOwner && member.role === "member" && !isCurrent;
    const pending = pendingRemoval?.userId === member.userId;
    return (
      <li className="member-row" key={member.userId}>
        <span className="member-row__avatar" aria-hidden="true">{monogram(member.displayName)}</span>
        <div className="member-row__text">
          <p className="member-row__name">
            {member.displayName}
            <span className="member-role">
              {isCurrent ? "Vous · " : ""}
              {LIBRARY_ROLE_LABELS[member.role]}
            </span>
          </p>
          <p className="member-row__detail">
            {member.role === "owner"
              ? "Gère les membres, le nom et la suppression de la bibliothèque."
              : "Peut ajouter, modifier et retirer les livres."}
          </p>
        </div>
        {removable ? (
          pending ? null : (
            <button
              className="linklike member-row__remove"
              type="button"
              onClick={() => setPendingRemoval(member)}
              aria-label={`Retirer ${member.displayName} de la bibliothèque`}
            >
              Retirer
            </button>
          )
        ) : null}
      </li>
    );
  };

  return (
    <Modal
      open={open}
      className="dialog dialog--share"
      labelledBy="share-dialog-heading"
      onClose={onClose}
      dismissible={false}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="share-dialog-heading">{title}</h2>
        <button
          className="icon-btn dialog__close"
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          disabled={busy !== null}
        >
          <Icon name="i-x" />
        </button>
      </div>
      <p className="dialog__text">
        Les membres voient tous les livres de la bibliothèque et peuvent les compléter.
        <strong> Chacun garde son statut de lecture, ses notes et ses avis.</strong>
      </p>

      {data === null && loadState === "loading" ? (
        <p className="share-state" role="status" aria-live="polite">Chargement des membres…</p>
      ) : null}

      {loadState === "error" ? (
        <div className="error-summary" role="alert">
          <p>{loadError}</p>
          <button className="error-summary__link" type="button" onClick={() => void refresh()}>
            Réessayer
          </button>
        </div>
      ) : null}

      {data ? (
        <>
          {feedback?.scope === "action" ? (
            <p className={feedback.error ? "share-feedback is-error" : "share-feedback"} role="alert">
              {feedback.error ? <Icon name="i-alert" /> : null}
              <span>{feedback.text}</span>
            </p>
          ) : null}

          <ul className="member-list" role="list">
            {data.members.map(memberRow)}
          </ul>

          {pendingRemoval ? (
            <div className="share-confirm" role="group" aria-label={`Retirer ${pendingRemoval.displayName}`}>
              <p className="share-confirm__text">
                Retirer {pendingRemoval.displayName} ? Cette personne n’aura plus accès à la bibliothèque
                ni à son suivi de lecture.
              </p>
              <div className="share-confirm__actions">
                <button className="btn btn--quiet btn--small" type="button" onClick={() => setPendingRemoval(null)} disabled={busy !== null}>
                  Annuler
                </button>
                <button
                  className="btn btn--danger btn--small"
                  type="button"
                  onClick={() => void handleRemoveMember(pendingRemoval)}
                  disabled={busy !== null}
                  aria-busy={busy === `member:${pendingRemoval.userId}`}
                >
                  Retirer
                </button>
              </div>
            </div>
          ) : null}

          {isOwner && data.invitations.length > 0 ? (
            <ul className="pending-list" aria-label="Invitations en attente" role="list">
              {data.invitations.map((invitation) => (
                <li className="pending-row" key={invitation.id}>
                  <span className="pending-row__email">{invitation.email}</span>
                  <span className="pending-badge">En attente</span>
                  <button
                    className="linklike"
                    type="button"
                    onClick={() => void handleCancelInvitation(invitation.id, invitation.email)}
                    disabled={busy !== null}
                    aria-label={`Annuler l’invitation de ${invitation.email}`}
                  >
                    Annuler
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {isOwner ? (
            <section className="invite" aria-labelledby="invite-title">
              <h3 className="invite__title" id="invite-title">Inviter une personne</h3>
              <p className="invite__hint">
                La personne doit déjà avoir un compte local. Elle recevra l’invitation dans son carnet.
              </p>
              <form className="invite__form" noValidate onSubmit={(event) => void handleInvite(event)} aria-busy={busy === "invite"}>
                <div className="invite__field">
                  <label className="field__label" htmlFor="invite-email">Adresse e-mail</label>
                  <input
                    ref={emailRef}
                    className="input"
                    id="invite-email"
                    name="email"
                    type="email"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="prenom@exemple.fr"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (feedback?.scope === "invite") setFeedback(null);
                    }}
                    aria-invalid={feedback?.scope === "invite" && feedback.error ? true : undefined}
                    aria-describedby="invite-feedback"
                  />
                </div>
                <button className="btn btn--primary" type="submit" disabled={busy !== null}>
                  Inviter
                </button>
              </form>
              <p
                className={feedback?.scope === "invite" && feedback.error ? "share-feedback is-error" : "share-feedback"}
                id="invite-feedback"
                role={feedback?.scope === "invite" && feedback.error ? "alert" : "status"}
                aria-live="polite"
              >
                {feedback?.scope === "invite" ? feedback.text : ""}
              </p>
            </section>
          ) : null}

          <p className="share-note">
            {isOwner
              ? "Seul le propriétaire peut inviter ou retirer des membres. Un membre peut quitter la bibliothèque à tout moment."
              : "Seul le propriétaire peut inviter ou retirer des membres. Vous pouvez quitter la bibliothèque à tout moment."}
          </p>

          {!isOwner ? (
            <div className="share-leave">
              {confirmLeave ? (
                <div className="share-confirm" role="group" aria-label="Quitter la bibliothèque">
                  <p className="share-confirm__text">
                    Quitter {quote(library?.name ?? "cette bibliothèque")} ? Votre suivi de lecture sera supprimé.
                  </p>
                  <div className="share-confirm__actions">
                    <button
                      className="btn btn--quiet btn--small"
                      type="button"
                      onClick={() => setConfirmLeave(false)}
                      disabled={busy !== null}
                    >
                      Annuler
                    </button>
                    <button
                      className="btn btn--danger btn--small"
                      type="button"
                      onClick={() => void handleLeave()}
                      disabled={busy !== null}
                      aria-busy={busy === "leave"}
                    >
                      Quitter
                    </button>
                  </div>
                </div>
              ) : (
                <button className="btn btn--quiet btn--small" type="button" onClick={() => setConfirmLeave(true)}>
                  Quitter la bibliothèque
                </button>
              )}
            </div>
          ) : null}

          <div className="form-actions">
            <button className="btn btn--quiet" type="button" onClick={onClose}>
              Fermer
            </button>
          </div>
        </>
      ) : null}
    </Modal>
  );
}
