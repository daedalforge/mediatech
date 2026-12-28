import type { InvitationForUser } from "../../shared/api.js";
import type { User } from "../../domain/types.js";
import { monogram } from "../format.js";
import { Icon } from "../icons.js";
import type { InstallPromptEvent } from "../pwa.js";
import { InstallAppButton } from "./InstallAppButton.js";
import { InvitationsPanel } from "./InvitationsPanel.js";
import { Modal } from "./Modal.js";

interface MobileSettingsDialogProps {
  readonly open: boolean;
  readonly user: User;
  readonly invitations: readonly InvitationForUser[];
  readonly invitationBusyId: string | null;
  readonly onAcceptInvitation: (invitation: InvitationForUser) => Promise<void>;
  readonly onDeclineInvitation: (invitation: InvitationForUser) => Promise<void>;
  readonly canManageLibraries: boolean;
  readonly onManageLibraries: () => void;
  readonly canManageLocations: boolean;
  readonly onManageLocations: () => void;
  readonly installPrompt: InstallPromptEvent | null;
  readonly appInstalled: boolean;
  readonly onInstallPromptConsumed: () => void;
  readonly loggingOut: boolean;
  readonly onLogout: () => Promise<void>;
  readonly onClose: () => void;
}

/** Feuille mobile des réglages : compte, emplacements, installation et invitations. */
export function MobileSettingsDialog({
  open,
  user,
  invitations,
  invitationBusyId,
  onAcceptInvitation,
  onDeclineInvitation,
  canManageLibraries,
  onManageLibraries,
  canManageLocations,
  onManageLocations,
  installPrompt,
  appInstalled,
  onInstallPromptConsumed,
  loggingOut,
  onLogout,
  onClose,
}: MobileSettingsDialogProps) {
  return (
    <Modal
      open={open}
      className="dialog dialog--mobile-sheet dialog--mobile-settings"
      labelledBy="mobile-settings-title"
      onClose={onClose}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="mobile-settings-title">
          Réglages
        </h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>

      <section className="mobile-settings__account" aria-label="Compte">
        <span className="mobile-settings__avatar" aria-hidden="true">
          {monogram(user.displayName)}
        </span>
        <span className="mobile-settings__identity">
          <span className="mobile-settings__name">{user.displayName}</span>
          <span className="mobile-settings__detail">{user.email} · Compte local</span>
        </span>
      </section>

      <div className="mobile-settings__actions">
        {canManageLibraries ? (
          <button className="mobile-sheet-action" type="button" onClick={onManageLibraries}>
            <Icon name="i-book" />
            <span>Gérer les bibliothèques</span>
          </button>
        ) : null}
        {canManageLocations ? (
          <button className="mobile-sheet-action" type="button" onClick={onManageLocations}>
            <Icon name="i-pin" />
            <span>Gérer les emplacements</span>
          </button>
        ) : null}
        <InstallAppButton
          promptEvent={installPrompt}
          installed={appInstalled}
          onPromptConsumed={onInstallPromptConsumed}
        />
        <button
          className="mobile-sheet-action mobile-sheet-action--danger"
          type="button"
          onClick={() => void onLogout()}
          disabled={loggingOut}
        >
          <Icon name="i-x" />
          <span>{loggingOut ? "Déconnexion…" : "Se déconnecter"}</span>
        </button>
      </div>

      {invitations.length > 0 ? (
        <div className="mobile-settings__invitations">
          <InvitationsPanel
            invitations={invitations}
            busyId={invitationBusyId}
            onAccept={onAcceptInvitation}
            onDecline={onDeclineInvitation}
          />
        </div>
      ) : null}
    </Modal>
  );
}
