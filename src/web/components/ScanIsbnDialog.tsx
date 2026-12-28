import { useEffect, useRef, useState, type FormEvent } from "react";
import { normalizeIsbn } from "../../domain/isbn.js";
import {
  scannerErrorMessage,
  startIsbnScanner,
  type IsbnScanSession,
  type StartIsbnScan,
} from "../isbn-scan.js";
import { Icon } from "../icons.js";
import { Modal } from "./Modal.js";

interface ScanIsbnDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onDetected: (isbn: string) => void;
  /** Point d'injection pour les tests ; le scanner ZXing réel est utilisé par défaut. */
  readonly startScan?: StartIsbnScan;
}

type ScanStatus = "starting" | "scanning" | "detected" | "error";

export function ScanIsbnDialog({
  open,
  onClose,
  onDetected,
  startScan = startIsbnScanner,
}: ScanIsbnDialogProps) {
  const [status, setStatus] = useState<ScanStatus>("starting");
  const [error, setError] = useState("");
  const [manualIsbn, setManualIsbn] = useState("");
  const [manualError, setManualError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const manualInputRef = useRef<HTMLInputElement>(null);
  const onDetectedRef = useRef(onDetected);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (open) return;
    setStatus("starting");
    setError("");
    setManualIsbn("");
    setManualError("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setStatus("starting");
    setError("");
    setManualIsbn("");
    setManualError("");

    const video = videoRef.current;
    if (!video) {
      setStatus("error");
      setError(scannerErrorMessage(null));
      return;
    }

    let disposed = false;
    let session: IsbnScanSession | null = null;

    // Le délai évite de demander deux fois la caméra lorsque React StrictMode
    // rejoue les effets de montage en développement.
    const timer = window.setTimeout(() => {
      void startScan({
        video,
        onDetected: (isbn) => {
          if (disposed) return;
          setStatus("detected");
          onDetectedRef.current(isbn);
        },
      })
        .then((started) => {
          if (disposed) {
            started.stop();
            return;
          }
          session = started;
          setStatus("scanning");
        })
        .catch((scanError: unknown) => {
          if (disposed) return;
          setStatus("error");
          setError(scannerErrorMessage(scanError));
          manualInputRef.current?.focus();
        });
    }, 0);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      session?.stop();
    };
  }, [open, startScan]);

  function handleManualSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const normalized = normalizeIsbn(manualIsbn);
    if (normalized === null) {
      setManualError(
        "Cet ISBN n’est pas valide. Vérifiez les chiffres et la clé de contrôle.",
      );
      manualInputRef.current?.focus();
      return;
    }
    setManualError("");
    setStatus("detected");
    onDetectedRef.current(normalized);
  }

  const scanning = status === "starting" || status === "scanning" || status === "detected";
  const statusText =
    status === "starting"
      ? "Ouverture de la caméra…"
      : status === "scanning"
        ? "Placez le code-barres au dos du livre dans le cadre, horizontal ou vertical. La caméra s’arrête dès que l’ISBN est reconnu."
        : status === "detected"
          ? "ISBN reconnu."
          : "";

  return (
    <Modal
      open={open}
      className="dialog dialog--scan"
      labelledBy="scan-heading"
      onClose={onClose}
      dismissible={false}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="scan-heading">Scanner l’ISBN</h2>
        <button className="icon-btn dialog__close" type="button" onClick={onClose} aria-label="Fermer">
          <Icon name="i-x" />
        </button>
      </div>
      <p className="dialog__text">
        Utilisez l’appareil photo de votre téléphone pour lire le code-barres du livre.
        Aucune image n’est envoyée au serveur.
      </p>

      <div className={`scanner${scanning ? "" : " scanner--hidden"}`}>
        <div className="scanner__viewport">
          <video ref={videoRef} className="scanner__video" muted playsInline aria-hidden="true" />
          <span className="scanner__frame" aria-hidden="true" />
        </div>
        <p className="scanner__status" role="status" aria-live="polite">
          {statusText}
        </p>
        {status === "scanning" ? (
          <p className="field__hint">
            Si le code-barres est flou, éloignez légèrement le téléphone pour permettre la mise au point.
          </p>
        ) : null}
      </div>

      {status === "error" ? (
        <p className="scanner__error" role="alert">{error}</p>
      ) : null}

      <form className="scan-manual" onSubmit={handleManualSubmit} noValidate>
        <label className="field__label" htmlFor="scan-manual-isbn">
          Ou saisissez l’ISBN
        </label>
        <p className="field__hint" id="scan-manual-hint">
          ISBN-10 ou ISBN-13, avec ou sans tirets. La saisie manuelle reste disponible si
          la caméra est indisponible.
        </p>
        <div className="scan-manual__row">
          <input
            ref={manualInputRef}
            className="input"
            id="scan-manual-isbn"
            name="scan-isbn"
            type="text"
            inputMode="text"
            maxLength={32}
            autoComplete="off"
            spellCheck={false}
            placeholder="978…"
            aria-describedby="scan-manual-hint"
            aria-invalid={manualError ? true : undefined}
            aria-errormessage={manualError ? "scan-manual-error" : undefined}
            value={manualIsbn}
            onChange={(event) => {
              setManualIsbn(event.target.value);
              if (manualError) setManualError("");
            }}
          />
          <button className="btn btn--secondary" type="submit">
            Utiliser cet ISBN
          </button>
        </div>
        {manualError ? (
          <p className="field__error" id="scan-manual-error" role="alert">
            <Icon name="i-alert" />
            <span>{manualError}</span>
          </p>
        ) : null}
      </form>

      <div className="form-actions">
        <button className="btn btn--quiet" type="button" onClick={onClose}>
          Annuler
        </button>
      </div>
    </Modal>
  );
}
