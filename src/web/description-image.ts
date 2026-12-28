import {
  ASSISTANT_IMAGE_MAX_BYTES,
  isAssistantImageContentType,
} from "../shared/assistant.js";
import { CoverImageError, resizeImageToJpeg } from "./cover-image.js";

/** Plus grand côté conservé avant l'envoi au modèle de vision (texte lisible, coût maîtrisé). */
export const DESCRIPTION_IMAGE_MAX_EDGE = 1_600;

export interface PrepareDescriptionImageOptions {
  readonly maxBytes?: number;
  readonly maxEdge?: number;
  readonly resize?: (file: File) => Promise<File>;
}

/**
 * Valide puis prépare une photo de description : conversion JPEG, longueur maximale
 * et poids sous la limite avant l'envoi au fournisseur de vision.
 */
export async function prepareDescriptionImage(
  file: File,
  options: PrepareDescriptionImageOptions = {},
): Promise<File> {
  if (file.type !== "" && !isAssistantImageContentType(file.type)) {
    throw new CoverImageError(
      "invalid-type",
      "Format d'image non pris en charge. Utilisez JPEG, PNG, WebP ou GIF.",
    );
  }
  const maxBytes = options.maxBytes ?? ASSISTANT_IMAGE_MAX_BYTES;
  const maxEdge = options.maxEdge ?? DESCRIPTION_IMAGE_MAX_EDGE;
  const resize =
    options.resize ??
    ((image: File) =>
      resizeImageToJpeg(image, { maxBytes, maxEdge, fallbackName: "description" }));
  const prepared = await resize(file);
  if (prepared.size > maxBytes) {
    throw new CoverImageError(
      "too-large",
      "Impossible de redimensionner l'image sous 2 Mo. Essayez une autre image.",
    );
  }
  return prepared;
}
