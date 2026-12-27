import { isbnFromBarcode } from "../domain/isbn.js";
import type { BrowserMultiFormatReader, IScannerControls } from "@zxing/browser";
import type { BarcodeFormat } from "@zxing/library";

export interface IsbnScanOptions {
  readonly video: HTMLVideoElement;
  readonly onDetected: (isbn: string) => void;
}

export interface IsbnScanSession {
  /** Libère la caméra et arrête la boucle de lecture. */
  stop: () => void;
}

export type StartIsbnScan = (options: IsbnScanOptions) => Promise<IsbnScanSession>;

/** Lit un ISBN dans une photo prise par l'appareil photo natif. */
export type ReadIsbnFromImage = (image: Blob) => Promise<string | null>;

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

/**
 * Détecte iOS, y compris iPadOS qui se présente comme un Mac tactile.
 * Sur iOS, la permission caméra de getUserMedia n'est pas conservée d'un
 * lancement à l'autre en mode installé : on passe par l'appareil photo natif.
 */
export function isIosDevice(
  userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent,
  maxTouchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints,
): boolean {
  return /iP(?:hone|ad|od)/i.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1);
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

interface Scanner {
  readonly reader: BrowserMultiFormatReader;
  readonly ean13: BarcodeFormat;
}

/** Charge ZXing à la demande et applique les mêmes réglages à tous les scans. */
async function createScanner(): Promise<Scanner> {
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
  return { reader, ean13: BarcodeFormat.EAN_13 };
}

/**
 * Ouvre la caméra arrière et lit les codes-barres EAN-13.
 * Le décodeur est chargé à la demande pour ne pas alourdir le chargement initial.
 */
export async function startIsbnScanner({
  video,
  onDetected,
}: IsbnScanOptions): Promise<IsbnScanSession> {
  const { reader, ean13 } = await createScanner();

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
      if (result.getBarcodeFormat() !== ean13) return;
      const isbn = isbnFromBarcode(result.getText());
      if (!isbn) return;
      stopped = true;
      scanControls.stop();
      onDetected(isbn);
    },
  );

  return { stop };
}

/**
 * Lit un code-barres EAN-13 sur une photo. Retourne null si aucune image
 * valide n'est trouvée ; les erreurs de lecture de fichier remontent.
 */
export async function scanIsbnFromImage(image: Blob): Promise<string | null> {
  if (image.type !== "" && !image.type.startsWith("image/")) {
    throw new Error("Le fichier sélectionné n’est pas une image.");
  }
  const { reader, ean13 } = await createScanner();
  const url = URL.createObjectURL(image);
  try {
    const result = await reader.decodeFromImageUrl(url);
    if (result.getBarcodeFormat() !== ean13) return null;
    return isbnFromBarcode(result.getText());
  } catch (error) {
    if (errorName(error) === "NotFoundException") return null;
    throw error;
  } finally {
    URL.revokeObjectURL(url);
  }
}
