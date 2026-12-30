import { useState } from "react";
import type { Book, Library, LoanView, Location, LocationLevel, User } from "../../domain/types.js";
import type { InvitationForUser, LibrarySummary } from "../../shared/api.js";
import type { LibraryApi } from "../api.js";
import { monogram } from "../format.js";
import { Icon } from "../icons.js";
import type { InstallPromptEvent } from "../pwa.js";
import { InstallAppButton } from "./InstallAppButton.js";
import { SettingsLibrariesPanel } from "./SettingsLibrariesPanel.js";
import { SettingsLocationsPanel } from "./SettingsLocationsPanel.js";
import { SettingsSharingPanel } from "./SettingsSharingPanel.js";
import { SettingsTagsPanel } from "./SettingsTagsPanel.js";
import { ThemeSettings } from "./ThemeSettings.js";

export type SettingsTab = "libraries" | "locations" | "tags" | "sharing" | "appearance";

interface SettingsSpaceProps {
  readonly api: LibraryApi;
  readonly user: User;
  readonly libraries: readonly LibrarySummary[];
  readonly locationLibraries: readonly Library[];
  readonly books: readonly Book[];
  readonly locations: readonly Location[];
  readonly loans: readonly LoanView[];
  readonly invitations: readonly InvitationForUser[];
  readonly invitationBusyId: string | null;
  readonly initialTab?: SettingsTab;
  readonly onCreateLibrary: (name: string) => Promise<void>;
  readonly onRenameLibrary: (id: string, name: string) => Promise<void>;
  readonly onDeleteLibrary: (id: string) => Promise<void>;
  readonly onLeaveLibrary: (library: LibrarySummary) => Promise<void>;
  readonly onSetDefaultLibrary: (library: LibrarySummary) => Promise<void>;
  readonly onViewLibraryBooks: (libraryId: string) => void;
  readonly onCreateLocation: (
    libraryId: string,
    parentId: string | null,
    level: LocationLevel,
    name: string,
  ) => Promise<void>;
  readonly onRenameLocation: (location: Location, name: string) => Promise<void>;
  readonly onDeleteLocation: (location: Location) => Promise<void>;
  readonly onShowUnlocated: () => void;
  readonly onApplyTagAction: (from: string, to: string | null) => Promise<void>;
  readonly onFilterTag: (tag: string) => void;
  readonly onAcceptInvitation: (invitation: InvitationForUser) => Promise<void>;
  readonly onDeclineInvitation: (invitation: InvitationForUser) => Promise<void>;
  readonly onNotify: (message: string, error?: boolean) => void;
  readonly installPrompt: InstallPromptEvent | null;
  readonly appInstalled: boolean;
  readonly onInstallPromptConsumed: () => void;
  readonly loggingOut: boolean;
  readonly onLogout: () => Promise<void>;
}

/**
 * Espace Réglages unifié en pleine page (desktop et mobile) : 5 onglets
 * internes sans modales empilées (Bibliothèques, Emplacements, Tags, Partage, Apparence).
 */
export function SettingsSpace({
  api,
  user,
  libraries,
  locationLibraries,
  books,
  locations,
  loans,
  invitations,
  invitationBusyId,
  initialTab = "libraries",
  onCreateLibrary,
  onRenameLibrary,
  onDeleteLibrary,
  onLeaveLibrary,
  onSetDefaultLibrary,
  onViewLibraryBooks,
  onCreateLocation,
  onRenameLocation,
  onDeleteLocation,
  onShowUnlocated,
  onApplyTagAction,
  onFilterTag,
  onAcceptInvitation,
  onDeclineInvitation,
  onNotify,
  installPrompt,
  appInstalled,
  onInstallPromptConsumed,
  loggingOut,
  onLogout,
}: SettingsSpaceProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [selectedLibraryId, setSelectedLibraryId] = useState<string | null>(null);

  const tabs: readonly { readonly id: SettingsTab; readonly label: string }[] = [
    { id: "libraries", label: "Bibliothèques" },
    { id: "locations", label: "Emplacements" },
    { id: "tags", label: "Tags" },
    {
      id: "sharing",
      label: invitations.length > 0 ? `Partage (${invitations.length})` : "Partage",
    },
    { id: "appearance", label: "Apparence" },
  ];

  return (
    <section className="settings-space" aria-labelledby="settings-space-title">
      <div className="settings-space__head">
        <h1 className="page-title settings-space__title" id="settings-space-title">
          Réglages
        </h1>
        <p className="settings-space__sub">
          Gérez vos bibliothèques, emplacements, tags, partages et l’apparence au même endroit.
        </p>
      </div>

      <div className="settings-layout">
        <nav className="settings-nav" role="tablist" aria-label="Rubriques des réglages">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              className={`settings-nav__item${activeTab === tab.id ? " is-active" : ""}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id !== "libraries") setSelectedLibraryId(null);
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="settings-panel" role="tabpanel">
          {activeTab === "libraries" ? (
            <SettingsLibrariesPanel
              api={api}
              currentUserId={user.id}
              libraries={libraries}
              books={books}
              locations={locations}
              loans={loans}
              selectedLibraryId={selectedLibraryId}
              onSelectLibrary={setSelectedLibraryId}
              onCreateLibrary={onCreateLibrary}
              onRenameLibrary={onRenameLibrary}
              onDeleteLibrary={onDeleteLibrary}
              onLeaveLibrary={onLeaveLibrary}
              onSetDefaultLibrary={onSetDefaultLibrary}
              onViewLibraryBooks={onViewLibraryBooks}
              onNotify={onNotify}
            />
          ) : null}

          {activeTab === "locations" ? (
            <SettingsLocationsPanel
              libraries={locationLibraries}
              locations={locations}
              books={books}
              onCreateLocation={onCreateLocation}
              onRenameLocation={onRenameLocation}
              onDeleteLocation={onDeleteLocation}
              onShowUnlocated={onShowUnlocated}
            />
          ) : null}

          {activeTab === "tags" ? (
            <SettingsTagsPanel
              books={books}
              onApply={onApplyTagAction}
              onFilterTag={onFilterTag}
            />
          ) : null}

          {activeTab === "sharing" ? (
            <SettingsSharingPanel
              api={api}
              currentUserId={user.id}
              libraries={libraries}
              invitations={invitations}
              invitationBusyId={invitationBusyId}
              onAcceptInvitation={onAcceptInvitation}
              onDeclineInvitation={onDeclineInvitation}
              onOpenLibraryDetail={(libraryId) => {
                setSelectedLibraryId(libraryId);
                setActiveTab("libraries");
              }}
              onNotify={onNotify}
            />
          ) : null}

          {activeTab === "appearance" ? (
            <div>
              <div className="settings-panel__head">
                <div>
                  <h2 className="settings-panel__title">Apparence</h2>
                  <p className="settings-panel__desc">
                    Choisissez un thème ou créez le vôtre : il suit votre compte sur tous vos appareils.
                  </p>
                </div>
              </div>
              <ThemeSettings />

              <section className="settings-account-card" aria-label="Compte et application">
                <div className="settings-account-card__id">
                  <span className="mobile-settings__avatar" aria-hidden="true">
                    {monogram(user.displayName)}
                  </span>
                  <div>
                    <p className="mobile-settings__name">{user.displayName}</p>
                    <p className="mobile-settings__detail">{user.email} · Compte local</p>
                  </div>
                </div>
                <div className="settings-panel__actions">
                  <InstallAppButton
                    promptEvent={installPrompt}
                    installed={appInstalled}
                    onPromptConsumed={onInstallPromptConsumed}
                  />
                  <button
                    className="btn btn--secondary btn--small library-card__danger"
                    type="button"
                    onClick={() => void onLogout()}
                    disabled={loggingOut}
                  >
                    <Icon name="i-x" />
                    <span>{loggingOut ? "Déconnexion…" : "Se déconnecter"}</span>
                  </button>
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
