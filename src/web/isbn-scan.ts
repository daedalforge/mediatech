import { isbnFromBarcode } from "../domain/isbn.js";
import type { IScannerControls } from "@zxing/browser";

export interface IsbnScanOptions {
  readonly video: HTMLVideoElement;
  readonly onDetected: (isbn: string) => void;
}

export interface IsbnScanSession {
  /** Libère la caméra et arrête la boucle de lecture. */
  stop: () => void;
}

export type StartIsbnScan = (options: IsbnScanOptions) => Promise<IsbnScanSession>;

const CAMERA_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  NotAllowedError:
    "L’accès à la caméra a été refusé. Autorisez la caméra pour ce site dans les réglages du navigateur, puis réessayez.",
  SecurityError:
    "L’accès à la caméra est bloqué par le navigateur. Vérifiez les autorisations du site, puis réessayez.",
  NotFoundError: "Aucune caméra n’a été trouvée sur cet appareil.",
  DevicesNotFoundError: "Aucune caméra n’a été trouvée sur cet appareil.",
  NotReadableError: "La caméra est déjà utilisée par une autre application.",
  TrackStartError: "La caméra est déjà utilisée par une autre application.",
  OverconstrainedError: "La caméra disponible ne permet pas de démarrer le scan.",
  AbortError: "La caméra n’a pas pu démarrer. Réessayez.",
};

function errorName(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("name" in error)) return null;
  const name = (error as { name?: unknown }).name;
  return typeof name === "string" ? name : null;
}

/** Message lisible pour une erreur d'ouverture de la caméra. */
export function scannerErrorMessage(error: unknown): string {
  const name = errorName(error);
  const known = name === null ? undefined : CAMERA_ERROR_MESSAGES[name];
  return (
    known ??
    "Impossible d’ouvrir la caméra. Vérifiez qu’elle est autorisée et que Mediatech est ouvert en HTTPS, ou saisissez l’ISBN manuellement."
  );
}

/**
 * Ouvre la caméra arrière et lit les codes-barres EAN-13.
 * Le décodeur est chargé à la demande pour ne pas alourdir le chargement initial.
 */
export async function startIsbnScanner({
  video,
  onDetected,
}: IsbnScanOptions): Promise<IsbnScanSession> {
  const { BrowserMultiFormatReader, BarcodeFormat } = await import("@zxing/browser");
  const reader = new BrowserMultiFormatReader();
  reader.possibleFormats = [BarcodeFormat.EAN_13];

  let stopped = false;
  let controls: IScannerControls | null = null;

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    controls?.stop();
  };

  controls = await reader.decodeFromConstraints(
    { video: { facingMode: { ideal: "environment" } } },
    video,
    (result, _error, scanControls) => {
      if (stopped || !result) return;
      if (result.getBarcodeFormat() !== BarcodeFormat.EAN_13) return;
      const isbn = isbnFromBarcode(result.getText());
      if (!isbn) return;
      stopped = true;
      scanControls.stop();
      onDetected(isbn);
    },
  );

  return { stop };
}
