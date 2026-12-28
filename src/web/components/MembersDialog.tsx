import { useCallback, useEffect, useRef, useState } from "react";
import { LIBRARY_ROLE_LABELS } from "../../domain/types.js";
import type { LibraryMembersResponse, LibrarySummary } from "../../shared/api.js";
import type { LibraryApi } from "../api.js";
import { monogram, plural, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";

interface MembersDialogProps {
  readonly open: boolean;
  readonly libraries: readonly LibrarySummary[];
  readonly currentUserId: string;
  readonly api: LibraryApi;
  readonly sheet: boolean;
  readonly onManageLibrary: (library: LibrarySummary) => void;
  readonly onClose: () => void;
}

type LoadState = "loading" | "ready" | "error";

/** Vue d'ensemble des membres et invitations, par bibliothèque. La gestion reste dans ShareLibraryDialog. */
export function MembersDialog({
  open,
  libraries,
  currentUserId,
  api,
  sheet,
  onManageLibrary,
  onClose,
}: MembersDialogProps) {
  const [data, setData] = useState<ReadonlyMap<string, LibraryMembersResponse>>(new Map());
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const request = useRef(0);
  const libraryKey = libraries.map((library) => library.id).join("|");

  const load = useCallback(async (): Promise<void> => {
    const current = ++request.current;
    setLoadState("loading");
    setLoadError("");
    try {
      const entries = await Promise.all(
        libraries.map(async (library) => [library.id, await api.listLibraryMembers(library.id)] as const),
      );
      if (current !== request.current) return;
      setData(new Map(entries));
      setLoadState("ready");
    } catch (error) {
      if (current !== request.current) return;
      setLoadError(toErrorMessage(error, "Impossible de charger les membres."));
      setLoadState("error");
    }
  }, [api, libraries]);

  useEffect(() => {
    if (!open) return;
    void load();
    return () => {
      request.current += 1;
    };
  }, [libraryKey, load, open]);

  return (
    <Modal
      open={open}
      className={`dialog dialog--members${sheet ? " dialog--mobile-sheet" : ""}`}
      labelledBy="members-dialog-title"
      onClose={onClose}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="members-dialog-title">
          Membres et invitations
        </h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>
      <p className="dialog__text">
        Qui a accès à quelle bibliothèque. Une invitation ne donne accès qu’après acceptation.
      </p>

      {loadState === "loading" ? (
        <p className="share-state" role="status" aria-live="polite">
          Chargement des membres…
        </p>
      ) : null}

      {loadState === "error" ? (
        <div className="error-summary" role="alert">
          <p>{loadError}</p>
          <button className="error-summary__link" type="button" onClick={() => void load()}>
            Réessayer
          </button>
        </div>
      ) : null}

      {loadState === "ready" ? (
        <>
          {libraries.map((library) => {
            const members = data.get(library.id);
            if (!members) return null;
            const pending = members.invitations.length;
            const privateLibrary = members.members.length <= 1 && pending === 0;
            return (
              <section
                className="members-group"
                key={library.id}
                aria-labelledby={`members-group-${library.id}`}
              >
                <div className="members-group__head">
                  <div>
                    <h3 className="members-group__name" id={`members-group-${library.id}`}>
                      {library.name}
                    </h3>
                    <p className="members-group__detail">
                      {privateLibrary
                        ? "Carnet privé"
                        : `${plural(members.members.length, "membre", "membres")}${
                            pending > 0
                              ? ` · ${plural(pending, "invitation en attente", "invitations en attente")}`
                              : ""
                          }`}
                    </p>
                  </div>
                  <button
                    className="btn btn--quiet btn--small"
                    type="button"
                    onClick={() => onManageLibrary(library)}
                    aria-label={`Gérer les membres de ${library.name}`}
                  >
                    <Icon name="i-users" />
                    <span>Gérer</span>
                  </button>
                </div>
                <ul className="members-list" role="list">
                  {members.members.map((member) => {
                    const current = member.userId === currentUserId;
                    return (
                      <li className="member-row" key={member.userId}>
                        <span className="member-row__avatar" aria-hidden="true">
                          {monogram(member.displayName)}
                        </span>
                        <div className="member-row__text">
                          <p className="member-row__name">
                            {member.displayName}
                            <span className="member-role">
                              {current ? "Vous · " : ""}
                              {LIBRARY_ROLE_LABELS[member.role]}
                            </span>
                          </p>
                          <p className="member-row__detail">
                            {member.role === "owner"
                              ? "Gère les membres, le nom et la suppression de la bibliothèque."
                              : "Peut ajouter, modifier et retirer les livres."}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                  {members.invitations.map((invitation) => (
                    <li className="member-row member-row--invite" key={invitation.id}>
                      <span className="member-row__avatar" aria-hidden="true">
                        ?
                      </span>
                      <div className="member-row__text">
                        <p className="member-row__name">{invitation.email}</p>
                        <p className="member-row__detail">Invitation en attente</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <div className="info-note members-note">
            <Icon name="i-users" />
            <span>
              Seul le propriétaire invite, retire et change les rôles. Les membres gèrent les emplacements
              et les prêts de la bibliothèque.
            </span>
          </div>
        </>
      ) : null}
    </Modal>
  );
}
