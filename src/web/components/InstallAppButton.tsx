import { useState } from "react";
import { Icon } from "../icons.js";
import { isStandaloneDisplayMode, type InstallPromptEvent } from "../pwa.js";
import { Modal } from "./Modal.js";

interface InstallAppButtonProps {
  readonly promptEvent: InstallPromptEvent | null;
  readonly installed: boolean;
  readonly onPromptConsumed: () => void;
}

export function InstallAppButton({
  promptEvent,
  installed,
  onPromptConsumed,
}: InstallAppButtonProps) {
  const [helpOpen, setHelpOpen] = useState(false);

  if (installed || isStandaloneDisplayMode()) return null;

  async function handleInstall(): Promise<void> {
    if (!promptEvent) {
      setHelpOpen(true);
      return;
    }
    try {
      await promptEvent.prompt();
      await promptEvent.userChoice;
    } catch {
      setHelpOpen(true);
    } finally {
      onPromptConsumed();
    }
  }

  return (
    <>
      <button
        className="btn btn--secondary"
        type="button"
        onClick={() => void handleInstall()}
        aria-haspopup={promptEvent ? undefined : "dialog"}
      >
        <Icon name="i-download" />
        <span>Installer l’application</span>
      </button>
      <Modal
        open={helpOpen}
        className="dialog dialog--small"
        labelledBy="install-heading"
        onClose={() => setHelpOpen(false)}
      >
        <div className="dialog__head">
          <h2 className="dialog__title" id="install-heading">Installer Mediatech</h2>
          <button
            className="icon-btn dialog__close"
            type="button"
            onClick={() => setHelpOpen(false)}
            aria-label="Fermer"
          >
            <Icon name="i-x" />
          </button>
        </div>
        <p className="dialog__text">
          Retrouvez votre carnet directement sur l’écran d’accueil de votre téléphone, comme
          une application.
        </p>
        <div className="install-steps">
          <section aria-labelledby="install-ios">
            <h3 className="install-steps__title" id="install-ios">
              <Icon name="i-smartphone" />
              <span>iPhone et iPad</span>
            </h3>
            <ol className="install-steps__list">
              <li>Ouvrez Mediatech dans Safari.</li>
              <li>Touchez le bouton Partager.</li>
              <li>Choisissez « Sur l’écran d’accueil ».</li>
            </ol>
          </section>
          <section aria-labelledby="install-android">
            <h3 className="install-steps__title" id="install-android">
              <Icon name="i-smartphone" />
              <span>Android</span>
            </h3>
            <ol className="install-steps__list">
              <li>Ouvrez Mediatech dans Chrome.</li>
              <li>Touchez le menu ⋮.</li>
              <li>Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».</li>
            </ol>
          </section>
          <section aria-labelledby="install-desktop">
            <h3 className="install-steps__title" id="install-desktop">
              <Icon name="i-download" />
              <span>Ordinateur</span>
            </h3>
            <ol className="install-steps__list">
              <li>Dans Chrome ou Edge, utilisez l’icône d’installation de la barre d’adresse.</li>
            </ol>
          </section>
        </div>
        <p className="field__hint">
          L’application installée utilise les mêmes compte et bibliothèques que le site.
        </p>
        <div className="form-actions">
          <button className="btn btn--primary" type="button" onClick={() => setHelpOpen(false)}>
            Fermer
          </button>
        </div>
      </Modal>
    </>
  );
}
