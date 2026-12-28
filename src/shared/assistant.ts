import {
  MAX_COVER_BYTES,
  isAllowedCoverContentType,
  type CoverContentType,
} from "./covers.js";

/** Formats audio acceptés pour la transcription serveur de la dictée. */
export const ASSISTANT_AUDIO_CONTENT_TYPES = [
  "audio/mp4",
  "audio/webm",
  "audio/ogg",
] as const;

export type AssistantAudioContentType = (typeof ASSISTANT_AUDIO_CONTENT_TYPES)[number];

/** Taille maximale d'un enregistrement vocal envoyé à la transcription (2 Mo). */
export const ASSISTANT_AUDIO_MAX_BYTES = 2_000_000;

export function isAssistantAudioContentType(
  value: string | undefined,
): value is AssistantAudioContentType {
  return value !== undefined && (ASSISTANT_AUDIO_CONTENT_TYPES as readonly string[]).includes(value);
}

export type AssistantImageContentType = CoverContentType;

/** Taille maximale d'une photo de description envoyée au fournisseur (2 Mo). */
export const ASSISTANT_IMAGE_MAX_BYTES = MAX_COVER_BYTES;

export function isAssistantImageContentType(
  value: string | undefined,
): value is AssistantImageContentType {
  return value !== undefined && isAllowedCoverContentType(value);
}
