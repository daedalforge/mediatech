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

interface RotatableLuminanceSource {
  width: number;
  height: number;
  tempCanvasElement?: unknown;
  rotate(angle: number): RotatableLuminanceSource;
}

const patchedLuminanceSources = new WeakSet<object>();

/**
 * Contourne deux défauts de @zxing/browser 0.2.1 (à retirer après correction
 * amont) : sa source de luminance ne réinitialise pas son canvas temporaire et
 * met à jour les pixels pivotés sans ses dimensions. Sans ce correctif,
 * TRY_HARDER ne peut pas lire un code-barres vertical.
 */
function patchZxingRotation(prototype: object): void {
  const source = prototype as unknown as RotatableLuminanceSource;
  if (patchedLuminanceSources.has(source)) return;
  const rotate = source.rotate;
  source.rotate = function rotateWithDimensions(angle: number): RotatableLuminanceSource {
    // En 0.2.1, tempCanvasElement reste indéfini : le test « null === … » de
    // getTempCanvasElement() échoue et la rotation ne crée pas de canvas.
    if (this.tempCanvasElement === undefined) this.tempCanvasElement = null;
    const previousWidth = this.width;
    const previousHeight = this.height;
    const rotated = rotate.call(this, angle);
    if (
      Math.abs(angle) % 180 === 90 &&
      rotated.width === previousWidth &&
      rotated.height === previousHeight
    ) {
      rotated.width = previousHeight;
      rotated.height = previousWidth;
    }
    return rotated;
  };
  patchedLuminanceSources.add(source);
}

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
  const [
    { BrowserMultiFormatReader, BarcodeFormat, HTMLCanvasElementLuminanceSource },
    { DecodeHintType },
  ] =
    await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
  patchZxingRotation(HTMLCanvasElementLuminanceSource.prototype);
  // TRY_HARDER explore toute l'image et tente une rotation à 90° : un code-barres
  // présenté verticalement (ou à l'envers) reste lisible.
  const hints = new Map([[DecodeHintType.TRY_HARDER, true]]);
  const reader = new BrowserMultiFormatReader(hints);
  reader.possibleFormats = [BarcodeFormat.EAN_13];

  let stopped = false;
  let controls: IScannerControls | null = null;

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    controls?.stop();
  };

  controls = await reader.decodeFromConstraints(
    {
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    },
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
