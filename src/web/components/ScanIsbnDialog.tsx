import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { normalizeIsbn } from "../../domain/isbn.js";
import {
  isIosDevice,
  scanIsbnFromImage,
  scannerErrorMessage,
  startIsbnScanner,
  type IsbnScanSession,
  type ReadIsbnFromImage,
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
  /** Point d'injection pour les tests ; la lecture ZXing réelle est utilisée par défaut. */
  readonly readImage?: ReadIsbnFromImage;
}

type ScanStatus = "starting" | "scanning" | "capture" | "decoding" | "detected" | "error";

const IMAGE_ERROR =
  "Aucun code-barres lisible sur cette photo. Rapprochez-vous, restez stable, puis reprenez une photo, ou saisissez l’ISBN.";

export function ScanIsbnDialog({
  open,
  onClose,
  onDetected,
  startScan = startIsbnScanner,
  readImage = scanIsbnFromImage,
}: ScanIsbnDialogProps) {
  const nativeCapture = isIosDevice();
  const [status, setStatus] = useState<ScanStatus>("starting");
  const [error, setError] = useState("");
  const [manualIsbn, setManualIsbn] = useState("");
  const [manualError, setManualError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const manualInputRef = useRef<HTMLInputElement>(null);
  const onDetectedRef = useRef(onDetected);
  const captureRequest = useRef(0);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (open) return;
    captureRequest.current += 1;
    setStatus("starting");
    setError("");
    setManualIsbn("");
    setManualError("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setStatus(nativeCapture ? "capture" : "starting");
    setError("");
    setManualIsbn("");
    setManualError("");

    if (nativeCapture) return;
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
  }, [nativeCapture, open, startScan]);

  async function handleImageSelected(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = "";
    if (!file) return;
    const request = ++captureRequest.current;
    setStatus("decoding");
    setError("");
    try {
      const isbn = await readImage(file);
      if (request !== captureRequest.current) return;
      if (isbn === null) {
        setStatus("error");
        setError(IMAGE_ERROR);
        manualInputRef.current?.focus();
        return;
      }
      setStatus("detected");
      onDetectedRef.current(isbn);
    } catch {
      if (request !== captureRequest.current) return;
      setStatus("error");
      setError(IMAGE_ERROR);
      manualInputRef.current?.focus();
    }
  }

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
    status === "capture"
      ? "Prenez une photo du code-barres du livre."
      : status === "decoding"
        ? "Lecture de la photo…"
        : status === "starting"
          ? "Ouverture de la caméra…"
          : status === "scanning"
            ? "Placez le code-barres au dos du livre dans le cadre, horizontal ou vertical. La caméra s’arrête dès que l’ISBN est reconnu."
            : status === "detected"
              ? "ISBN reconnu."
              : "";

  return (
    <Modal open={open} className="dialog dialog--scan" labelledBy="scan-heading" onClose={onClose}>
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

      {nativeCapture ? (
        <div className="scanner-capture">
          <p className="scanner__status" role="status" aria-live="polite">
            {statusText}
          </p>
          <label
            className={`btn btn--primary scanner-capture__button${
              status === "decoding" || status === "detected"
                ? " scanner-capture__button--disabled"
                : ""
            }`}
          >
            <Icon name="i-camera" />
            <span>Prendre une photo du code-barres</span>
            <input
              className="scanner-capture__input"
              type="file"
              accept="image/*"
              capture="environment"
              disabled={status === "decoding" || status === "detected"}
              onChange={(event) => void handleImageSelected(event)}
            />
          </label>
          <p className="field__hint">
            Sur iPhone et iPad, Mediatech utilise l’appareil photo natif : l’autorisation n’est
            pas redemandée à chaque ouverture de l’application.
          </p>
        </div>
      ) : (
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
      )}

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
