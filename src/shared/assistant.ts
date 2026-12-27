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
