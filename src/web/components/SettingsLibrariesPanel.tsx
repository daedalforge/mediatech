import { useCallback, useEffect, useState, type FormEvent } from "react";
import { libraryStats } from "../../domain/library.js";
import { LIBRARY_ROLE_LABELS, type Book, type LoanView, type Location } from "../../domain/types.js";
import type { LibraryMembersResponse, LibrarySummary } from "../../shared/api.js";
import type { LibraryApi } from "../api.js";
import { monogram, plural, quote, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import { libraryDisplayName } from "../library-labels.js";

interface SettingsLibrariesPanelProps {
  readonly api: LibraryApi;
  readonly currentUserId: string;
  readonly libraries: readonly LibrarySummary[];
  readonly books: readonly Book[];
  readonly locations: readonly Location[];
  readonly loans: readonly LoanView[];
  readonly selectedLibraryId: string | null;
  readonly onSelectLibrary: (id: string | null) => void;
  readonly onCreateLibrary: (name: string) => Promise<void>;
  readonly onRenameLibrary: (id: string, name: string) => Promise<void>;
  readonly onDeleteLibrary: (id: string) => Promise<void>;
  readonly onLeaveLibrary: (library: LibrarySummary) => Promise<void>;
  readonly onSetDefaultLibrary: (library: LibrarySummary) => Promise<void>;
  readonly onViewLibraryBooks: (libraryId: string) => void;
  readonly onNotify: (message: string, error?: boolean) => void;
}

/**
 * Gestion fine des bibliothèques dans Réglages : création inline, cartes
 * cliquables avec statistiques rapides, et fiche détaillée (stats, renommage,
 * membres/invitations, suppression ou départ).
 */
export function SettingsLibrariesPanel({
  api,
  currentUserId,
  libraries,
  books,
  locations,
  loans,
  selectedLibraryId,
  onSelectLibrary,
  onCreateLibrary,
  onRenameLibrary,
  onDeleteLibrary,
  onLeaveLibrary,
  onSetDefaultLibrary,
  onViewLibraryBooks,
  onNotify,
}: SettingsLibrariesPanelProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState("");
  const [busy, setBusy] = useState(false);

  const selectedLibrary = selectedLibraryId
    ? (libraries.find((library) => library.id === selectedLibraryId) ?? null)
    : null;

  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState("");
  const [confirmDanger, setConfirmDanger] = useState<"delete" | "leave" | null>(null);
  const [membersData, setMembersData] = useState<LibraryMembersResponse | null>(null);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteFeedback, setInviteFeedback] = useState<{
    readonly text: string;
    readonly error: boolean;
  } | null>(null);
  const [memberBusyId, setMemberBusyId] = useState<string | null>(null);

  const loadMembers = useCallback(
    async (libraryId: string): Promise<void> => {
      setMembersLoading(true);
      setMembersError("");
      try {
        const result = await api.listLibraryMembers(libraryId);
        setMembersData(result);
      } catch (error) {
        setMembersError(toErrorMessage(error, "Impossible de charger les membres."));
      } finally {
        setMembersLoading(false);
      }
    },
    [api],
  );

  useEffect(() => {
    setConfirmDanger(null);
    setRenameError("");
    setInviteEmail("");
    setInviteFeedback(null);
    setMembersData(null);
    if (selectedLibrary === null) return;
    setRenameValue(selectedLibrary.name);
    void loadMembers(selectedLibrary.id);
  }, [selectedLibrary?.id, selectedLibrary?.name, loadMembers]);

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = newName.trim();
    if (trimmed === "") {
      setCreateError("Indiquez un nom de bibliothèque.");
      return;
    }
    setBusy(true);
    setCreateError("");
    try {
      await onCreateLibrary(trimmed);
      setNewName("");
      setCreating(false);
    } catch (error) {
      setCreateError(toErrorMessage(error, "Impossible de créer la bibliothèque."));
    } finally {
      setBusy(false);
    }
  }

  async function handleRenameSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedLibrary) return;
    const trimmed = renameValue.trim();
    if (trimmed === "") {
      setRenameError("Le nom est obligatoire.");
      return;
    }
    setBusy(true);
    setRenameError("");
    try {
      await onRenameLibrary(selectedLibrary.id, trimmed);
    } catch (error) {
      setRenameError(toErrorMessage(error, "Impossible de renommer la bibliothèque."));
    } finally {
      setBusy(false);
    }
  }

  async function handleInviteSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedLibrary || busy) return;
    const email = inviteEmail.trim().toLowerCase();
    if (email === "") {
      setInviteFeedback({ text: "Saisissez une adresse e-mail.", error: true });
      return;
    }
    setBusy(true);
    setInviteFeedback(null);
    try {
      const invitation = await api.inviteMember(selectedLibrary.id, { email });
      setMembersData((current) =>
        current
          ? { ...current, invitations: [...current.invitations, invitation] }
          : current,
      );
      setInviteEmail("");
      setInviteFeedback({ text: `Invitation envoyée à ${invitation.email}.`, error: false });
      onNotify(`Invitation envoyée à ${invitation.email}.`);
    } catch (error) {
      setInviteFeedback({
        text: toErrorMessage(error, "Impossible d’envoyer l’invitation."),
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelInvitation(invitationId: string, email: string): Promise<void> {
    if (!selectedLibrary || memberBusyId !== null) return;
    setMemberBusyId(invitationId);
    try {
      await api.cancelInvitation(selectedLibrary.id, invitationId);
      setMembersData((current) =>
        current
          ? {
              ...current,
              invitations: current.invitations.filter((item) => item.id !== invitationId),
            }
          : current,
      );
      onNotify(`Invitation à ${email} annulée.`);
    } catch (error) {
      onNotify(toErrorMessage(error, "Impossible d’annuler l’invitation."), true);
    } finally {
      setMemberBusyId(null);
    }
  }

  async function handleRemoveMember(userId: string, name: string): Promise<void> {
    if (!selectedLibrary || memberBusyId !== null) return;
    setMemberBusyId(userId);
    try {
      await api.removeMember(selectedLibrary.id, userId);
      setMembersData((current) =>
        current
          ? {
              ...current,
              members: current.members.filter((member) => member.userId !== userId),
            }
          : current,
      );
      onNotify(`${name} a été retiré de la bibliothèque.`);
    } catch (error) {
      onNotify(toErrorMessage(error, "Impossible de retirer ce membre."), true);
    } finally {
      setMemberBusyId(null);
    }
  }

  async function handleConfirmDelete(): Promise<void> {
    if (!selectedLibrary || busy) return;
    setBusy(true);
    try {
      await onDeleteLibrary(selectedLibrary.id);
      onSelectLibrary(null);
      setConfirmDanger(null);
    } catch (error) {
      onNotify(toErrorMessage(error, "Impossible de supprimer la bibliothèque."), true);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmLeave(): Promise<void> {
    if (!selectedLibrary || busy) return;
    setBusy(true);
    try {
      await onLeaveLibrary(selectedLibrary);
      onSelectLibrary(null);
      setConfirmDanger(null);
    } catch (error) {
      onNotify(toErrorMessage(error, "Impossible de quitter la bibliothèque."), true);
    } finally {
      setBusy(false);
    }
  }

  if (selectedLibrary !== null) {
    const stats = libraryStats(selectedLibrary.id, books, locations, loans);
    const owner = selectedLibrary.role === "owner";
    const displayName = libraryDisplayName(selectedLibrary);

    return (
      <div className="settings-subview">
        <button
          className="settings-back"
          type="button"
          onClick={() => onSelectLibrary(null)}
        >
          ← Toutes les bibliothèques
        </button>

        <div className="settings-panel__head">
          <div>
            <h2 className="settings-panel__title">{displayName}</h2>
            <p className="settings-panel__desc">
              {owner ? "Vous êtes propriétaire" : `Partagée par ${selectedLibrary.ownerName}`}
            </p>
          </div>
          <div className="settings-panel__actions">
            {selectedLibrary.isDefault ? (
              <span className="lib-badge">
                <Icon name="i-star" />
                <span>Par défaut</span>
              </span>
            ) : (
              <button
                className="btn btn--secondary btn--small"
                type="button"
                onClick={() => void onSetDefaultLibrary(selectedLibrary)}
              >
                <Icon name="i-star" />
                <span>Définir par défaut</span>
              </button>
            )}
            <button
              className="btn btn--primary btn--small"
              type="button"
              onClick={() => onViewLibraryBooks(selectedLibrary.id)}
            >
              Voir {plural(stats.total, "livre", "livres")} →
            </button>
          </div>
        </div>

        <div className="kpi-grid" aria-label="Statistiques de la bibliothèque">
          <div className="kpi">
            <strong>{stats.total}</strong>
            <span>Livres</span>
          </div>
          <div className="kpi">
            <strong>{stats.read}</strong>
            <span>Lus ({stats.readPercent} %)</span>
          </div>
          <div className="kpi">
            <strong>{stats.reading}</strong>
            <span>En cours</span>
          </div>
          <div className="kpi">
            <strong>{stats.toRead}</strong>
            <span>À lire</span>
          </div>
          <div className="kpi">
            <strong>{stats.averageRating !== null ? stats.averageRating.toFixed(1) : "—"}</strong>
            <span>Note moyenne</span>
          </div>
          <div className="kpi">
            <strong>{stats.activeLoanCount}</strong>
            <span>Prêts actifs</span>
          </div>
          <div className="kpi">
            <strong>{stats.locationCount}</strong>
            <span>Emplacements</span>
          </div>
          <div className="kpi">
            <strong>{stats.unlocatedCount}</strong>
            <span>Non rangés</span>
          </div>
        </div>

        <div className="lib-progress">
          <div className="field__row">
            <span className="field__label">Progression de lecture</span>
            <span className="field__tag">
              {stats.read} lus · {stats.reading} en cours · {stats.toRead} à lire
            </span>
          </div>
          <div className="progress-bar" aria-hidden="true">
            <span className="progress-bar__read" style={{ width: `${stats.readPercent}%` }} />
            <span className="progress-bar__reading" style={{ width: `${stats.readingPercent}%` }} />
          </div>
        </div>

        {stats.topTags.length > 0 ? (
          <div className="field">
            <span className="field__label">Tags principaux</span>
            <div className="tags-wrap">
              {stats.topTags.map((tag) => (
                <span className="tag" key={tag.name}>
                  #{tag.name} ({tag.count})
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {owner ? (
          <form className="inline-panel-card settings-block" onSubmit={(event) => void handleRenameSubmit(event)}>
            <label className="field__label" htmlFor="settings-rename-lib">
              Renommer la bibliothèque
            </label>
            <div className="settings-inline-row">
              <input
                className="input"
                id="settings-rename-lib"
                value={renameValue}
                maxLength={80}
                disabled={busy}
                onChange={(event) => setRenameValue(event.target.value)}
              />
              <button className="btn btn--primary btn--small" type="submit" disabled={busy}>
                Enregistrer
              </button>
            </div>
            {renameError ? <p className="field__message is-error" role="alert">{renameError}</p> : null}
          </form>
        ) : null}

        <section className="inline-panel-card settings-block" aria-labelledby="lib-members-heading">
          <h3 className="field__label" id="lib-members-heading">Membres et invitations</h3>
          {membersLoading ? <p className="share-state">Chargement des membres…</p> : null}
          {membersError ? (
            <p className="field__message is-error" role="alert">{membersError}</p>
          ) : null}
          {membersData ? (
            <>
              <ul className="member-list" role="list">
                {membersData.members.map((member) => {
                  const isSelf = member.userId === currentUserId;
                  return (
                    <li className="member-row" key={member.userId}>
                      <span className="member-row__avatar" aria-hidden="true">
                        {monogram(member.displayName)}
                      </span>
                      <div className="member-row__text">
                        <p className="member-row__name">
                          {member.displayName}
                          <span className="member-role">
                            {isSelf ? "Vous · " : ""}
                            {LIBRARY_ROLE_LABELS[member.role]}
                          </span>
                        </p>
                        <p className="member-row__detail">
                          {member.role === "owner"
                            ? "Gère les membres, le nom et la suppression de la bibliothèque."
                            : "Peut ajouter, modifier et retirer les livres."}
                        </p>
                      </div>
                      {owner && member.role !== "owner" ? (
                        <button
                          className="linklike linklike--danger member-row__remove"
                          type="button"
                          disabled={memberBusyId !== null}
                          onClick={() => void handleRemoveMember(member.userId, member.displayName)}
                        >
                          Retirer
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {membersData.invitations.length > 0 ? (
                <ul className="pending-list" role="list">
                  {membersData.invitations.map((invitation) => (
                    <li className="pending-row" key={invitation.id}>
                      <span className="pending-row__email">{invitation.email}</span>
                      <span className="pending-badge">En attente</span>
                      {owner ? (
                        <button
                          className="linklike linklike--danger"
                          type="button"
                          disabled={memberBusyId !== null}
                          onClick={() =>
                            void handleCancelInvitation(invitation.id, invitation.email)
                          }
                        >
                          Annuler
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
          {owner ? (
            <form className="settings-inline-row" onSubmit={(event) => void handleInviteSubmit(event)}>
              <label className="sr-only" htmlFor="settings-invite-email">
                Adresse e-mail à inviter
              </label>
              <input
                className="input"
                id="settings-invite-email"
                type="email"
                placeholder="Inviter un compte local par e-mail…"
                value={inviteEmail}
                disabled={busy}
                onChange={(event) => setInviteEmail(event.target.value)}
              />
              <button className="btn btn--primary btn--small" type="submit" disabled={busy}>
                Inviter
              </button>
            </form>
          ) : null}
          {inviteFeedback ? (
            <p
              className={inviteFeedback.error ? "field__message is-error" : "field__message"}
              role={inviteFeedback.error ? "alert" : "status"}
            >
              {inviteFeedback.text}
            </p>
          ) : null}
        </section>

        <div className="settings-danger-zone">
          {owner ? (
            confirmDanger === "delete" ? (
              <div className="confirm-inline" role="alert">
                <p>
                  Supprimer {quote(selectedLibrary.name)} et définitivement{" "}
                  {plural(stats.total, "son livre", "ses livres")} ?
                </p>
                <div className="settings-panel__actions">
                  <button
                    className="btn btn--quiet btn--small"
                    type="button"
                    onClick={() => setConfirmDanger(null)}
                    disabled={busy}
                  >
                    Annuler
                  </button>
                  <button
                    className="btn btn--danger btn--small"
                    type="button"
                    onClick={() => void handleConfirmDelete()}
                    disabled={busy}
                  >
                    Supprimer la bibliothèque
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="btn btn--secondary btn--small library-card__danger"
                type="button"
                onClick={() => setConfirmDanger("delete")}
              >
                <Icon name="i-trash" />
                <span>Supprimer cette bibliothèque</span>
              </button>
            )
          ) : confirmDanger === "leave" ? (
            <div className="confirm-inline" role="alert">
              <p>
                Quitter {quote(displayName)} ? Votre suivi de lecture dans cette bibliothèque sera
                supprimé, pas les livres.
              </p>
              <div className="settings-panel__actions">
                <button
                  className="btn btn--quiet btn--small"
                  type="button"
                  onClick={() => setConfirmDanger(null)}
                  disabled={busy}
                >
                  Annuler
                </button>
                <button
                  className="btn btn--danger btn--small"
                  type="button"
                  onClick={() => void handleConfirmLeave()}
                  disabled={busy}
                >
                  Quitter la bibliothèque
                </button>
              </div>
            </div>
          ) : (
            <button
              className="btn btn--secondary btn--small library-card__danger"
              type="button"
              onClick={() => setConfirmDanger("leave")}
            >
              <span>Quitter cette bibliothèque</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="settings-panel__head">
        <div>
          <h2 className="settings-panel__title">Bibliothèques</h2>
          <p className="settings-panel__desc">
            Cliquez sur une bibliothèque pour consulter ses statistiques, ses membres et la gérer.
          </p>
        </div>
        <button
          className="btn btn--primary btn--small"
          type="button"
          onClick={() => {
            setCreating((current) => !current);
            setCreateError("");
          }}
        >
          <Icon name="i-plus" />
          <span>Nouvelle bibliothèque</span>
        </button>
      </div>

      {creating ? (
        <form className="inline-panel-card settings-block" onSubmit={(event) => void handleCreateSubmit(event)}>
          <label className="field__label" htmlFor="new-library-name">
            Nom de la nouvelle bibliothèque
          </label>
          <div className="settings-inline-row">
            <input
              className="input"
              id="new-library-name"
              placeholder="Ex : Romans, BD & Mangas, À lire cet été…"
              maxLength={80}
              value={newName}
              disabled={busy}
              autoFocus
              onChange={(event) => setNewName(event.target.value)}
            />
            <button className="btn btn--primary btn--small" type="submit" disabled={busy}>
              Créer
            </button>
            <button
              className="btn btn--quiet btn--small"
              type="button"
              onClick={() => {
                setCreating(false);
                setNewName("");
                setCreateError("");
              }}
              disabled={busy}
            >
              Annuler
            </button>
          </div>
          {createError ? <p className="field__message is-error" role="alert">{createError}</p> : null}
        </form>
      ) : null}

      {libraries.length === 0 ? (
        <p className="settings-panel__desc">Aucune bibliothèque pour l’instant.</p>
      ) : (
        <ul className="lib-stats-grid" role="list">
          {libraries.map((library) => {
            const stats = libraryStats(library.id, books, locations, loans);
            const displayName = libraryDisplayName(library);
            return (
              <li key={library.id}>
                <button
                  className="lib-stat-card"
                  type="button"
                  onClick={() => onSelectLibrary(library.id)}
                >
                  <div className="lib-stat-card__top">
                    <div>
                      <span className="sr-only">Ouvrir la fiche de</span>{" "}
                      <span className="lib-stat-card__name">{displayName}</span>
                      <span className="lib-stat-card__role">
                        {library.role === "owner"
                          ? "Propriétaire"
                          : `Partagée par ${library.ownerName}`}
                      </span>
                    </div>
                    {library.isDefault ? (
                      <span className="lib-badge">★ Par défaut</span>
                    ) : (
                      <span className="lib-stat-card__link">Fiche →</span>
                    )}
                  </div>
                  <div className="stat-mini-grid">
                    <div className="stat-mini">
                      <strong>{stats.total}</strong>
                      <span>Livres</span>
                    </div>
                    <div className="stat-mini">
                      <strong>{stats.reading}</strong>
                      <span>En cours</span>
                    </div>
                    <div className="stat-mini">
                      <strong>{stats.read}</strong>
                      <span>Lus</span>
                    </div>
                    <div className="stat-mini">
                      <strong>
                        {stats.averageRating !== null ? stats.averageRating.toFixed(1) : "—"}
                      </strong>
                      <span>Note</span>
                    </div>
                  </div>
                  <div className="progress-bar" aria-hidden="true">
                    <span className="progress-bar__read" style={{ width: `${stats.readPercent}%` }} />
                    <span className="progress-bar__reading" style={{ width: `${stats.readingPercent}%` }} />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
