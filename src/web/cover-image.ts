import { isAllowedCoverContentType, MAX_COVER_BYTES } from "../shared/covers.js";

export type CoverImageErrorCode = "invalid-type" | "decode-failed" | "resize-failed" | "too-large";

export class CoverImageError extends Error {
  readonly code: CoverImageErrorCode;

  constructor(code: CoverImageErrorCode, message: string) {
    super(message);
    this.name = "CoverImageError";
    this.code = code;
  }
}

export interface Dimensions {
  readonly width: number;
  readonly height: number;
}

/** Réduit des dimensions en conservant le rapport d'aspect, avec au moins 1 pixel par côté. */
export function scaledDimensions(width: number, height: number, scale: number): Dimensions {
  const factor = Math.min(1, Math.max(0, scale));
  return {
    width: Math.max(1, Math.round(width * factor)),
    height: Math.max(1, Math.round(height * factor)),
  };
}

/** Échelle initiale estimée pour ramener une image sous la taille maximale. */
export function initialCoverScale(byteSize: number, maxBytes: number): number {
  if (byteSize <= maxBytes || byteSize <= 0 || maxBytes <= 0) return 1;
  return Math.min(1, Math.max(0.1, Math.sqrt(maxBytes / byteSize) * 0.9));
}

const JPEG_QUALITIES = [0.86, 0.72, 0.6] as const;
const MAX_ROUNDS = 8;

export interface FitCoverImageOptions {
  readonly width: number;
  readonly height: number;
  readonly byteSize: number;
  readonly maxBytes?: number;
  readonly encode: (width: number, height: number, quality: number) => Promise<Blob>;
}

export interface FitCoverImageResult {
  readonly blob: Blob;
  readonly width: number;
  readonly height: number;
}

/** Essaie qualités et dimensions décroissantes jusqu'à passer sous la limite d'octets. */
export async function fitCoverImage(options: FitCoverImageOptions): Promise<FitCoverImageResult> {
  const maxBytes = options.maxBytes ?? MAX_COVER_BYTES;
  let size = scaledDimensions(
    options.width,
    options.height,
    initialCoverScale(options.byteSize, maxBytes),
  );
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    for (const quality of JPEG_QUALITIES) {
      const blob = await options.encode(size.width, size.height, quality);
      if (blob.size <= maxBytes) {
        return { blob, width: size.width, height: size.height };
      }
    }
    const next = scaledDimensions(size.width, size.height, 0.8);
    if (next.width === size.width && next.height === size.height) break;
    size = next;
  }
  throw new CoverImageError(
    "too-large",
    "Impossible de redimensionner l'image sous 2 Mo. Essayez une autre image.",
  );
}

interface DecodedImage {
  readonly source: CanvasImageSource;
  readonly width: number;
  readonly height: number;
  readonly release: () => void;
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    };
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Image illisible."));
      element.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function encodeJpeg(
  source: CanvasImageSource,
  width: number,
  height: number,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas indisponible.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Encodage impossible."));
      },
      "image/jpeg",
      quality,
    );
  });
}

export interface ResizeImageOptions {
  readonly maxBytes?: number;
  /** Longueur maximale du plus grand côté ; l'image est réduite proportionnellement si besoin. */
  readonly maxEdge?: number;
  /** Nom de base utilisé quand le fichier d'origine n'a pas de nom exploitable. */
  readonly fallbackName?: string;
}

/** Redimensionne et recompresse une image en JPEG pour qu'elle tienne sous la limite. */
export async function resizeImageToJpeg(
  file: File,
  options: ResizeImageOptions = {},
): Promise<File> {
  let decoded: DecodedImage;
  try {
    decoded = await decodeImage(file);
  } catch {
    throw new CoverImageError(
      "decode-failed",
      "Impossible de lire l'image. Essayez avec une autre image.",
    );
  }
  try {
    const maxBytes = options.maxBytes ?? MAX_COVER_BYTES;
    const longestEdge = Math.max(decoded.width, decoded.height);
    const edgeScale =
      options.maxEdge === undefined ? 1 : Math.min(1, options.maxEdge / longestEdge);
    const capped = scaledDimensions(decoded.width, decoded.height, edgeScale);
    const result = await fitCoverImage({
      width: capped.width,
      height: capped.height,
      // Quand la longueur maximale a déjà réduit l'image, on ne pré-réduit plus
      // d'après le poids du fichier d'origine : la boucle s'arrête dès que ça tient.
      byteSize: options.maxEdge === undefined ? file.size : 0,
      maxBytes,
      encode: (width, height, quality) =>
        encodeJpeg(decoded.source, width, height, quality),
    });
    const baseName = file.name.replace(/\.[^./]+$/, "") || options.fallbackName || "image";
    return new File([result.blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } catch (error) {
    if (error instanceof CoverImageError) throw error;
    throw new CoverImageError(
      "resize-failed",
      "Impossible de redimensionner l'image. Essayez avec une autre image.",
    );
  } finally {
    decoded.release();
  }
}

/** Redimensionne et recompresse une image de couverture pour qu'elle tienne sous la limite. */
export async function resizeCoverImage(file: File, maxBytes = MAX_COVER_BYTES): Promise<File> {
  return resizeImageToJpeg(file, { maxBytes, fallbackName: "couverture" });
}

export interface PrepareCoverImageOptions {
  readonly maxBytes?: number;
  readonly resize?: (file: File, maxBytes: number) => Promise<File>;
}

/** Valide le format, puis redimensionne l'image uniquement si elle dépasse la limite. */
export async function prepareCoverImage(
  file: File,
  options: PrepareCoverImageOptions = {},
): Promise<File> {
  if (file.type !== "" && !isAllowedCoverContentType(file.type)) {
    throw new CoverImageError(
      "invalid-type",
      "Format d'image non pris en charge. Utilisez JPEG, PNG, WebP ou GIF.",
    );
  }
  const maxBytes = options.maxBytes ?? MAX_COVER_BYTES;
  if (file.size <= maxBytes) return file;
  const resize = options.resize ?? resizeCoverImage;
  const resized = await resize(file, maxBytes);
  if (resized.size > maxBytes) {
    throw new CoverImageError(
      "too-large",
      "Impossible de redimensionner l'image sous 2 Mo. Essayez une autre image.",
    );
  }
  return resized;
}
