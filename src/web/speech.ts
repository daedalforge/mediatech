/** Petits adaptateurs autour des API voix du navigateur, sans dépendance externe. */

import type { AssistantAudioContentType } from "../shared/assistant.js";

export interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

export interface SpeechRecognitionResultLike {
  readonly length: number;
  item(index: number): SpeechRecognitionAlternativeLike | null;
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  item(index: number): SpeechRecognitionResultLike | null;
}

export interface SpeechRecognitionResultEventLike extends Event {
  readonly results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

/** Retourne le constructeur de dictée du navigateur, ou `null` s'il est absent. */
export function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const scope = window as SpeechWindow;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function firstSpeechTranscript(event: SpeechRecognitionResultEventLike): string {
  for (let index = 0; index < event.results.length; index += 1) {
    const result = event.results.item(index);
    const alternative = result?.item(0) ?? null;
    const transcript = alternative?.transcript.trim() ?? "";
    if (transcript !== "") return transcript;
  }
  return "";
}

export function speechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

/** Prépare une phrase en français avec une voix française si le navigateur en propose. */
export function createFrenchSpeech(text: string): SpeechSynthesisUtterance | null {
  if (!speechSynthesisSupported()) return null;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  utterance.rate = 0.98;
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((candidate) => candidate.lang.toLowerCase().startsWith("fr"));
  if (voice) utterance.voice = voice;
  return utterance;
}

export function cancelSpeech(): void {
  if (speechSynthesisSupported()) window.speechSynthesis.cancel();
}

export interface AudioRecordingFormat {
  readonly recorderMimeType: string;
  readonly contentType: AssistantAudioContentType;
}

const AUDIO_RECORDING_FORMATS: readonly AudioRecordingFormat[] = [
  { recorderMimeType: "audio/mp4", contentType: "audio/mp4" },
  { recorderMimeType: "audio/webm;codecs=opus", contentType: "audio/webm" },
  { recorderMimeType: "audio/webm", contentType: "audio/webm" },
  { recorderMimeType: "audio/ogg;codecs=opus", contentType: "audio/ogg" },
  { recorderMimeType: "audio/ogg", contentType: "audio/ogg" },
];

/** Vrai pour iPhone, iPad et l’iPadOS qui se présente comme un Mac tactile. */
export function isIosBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const userAgent = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(userAgent) ||
    (userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

export function browserAudioRecordingSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

/** Choisit un format d’enregistrement compris par le navigateur et le serveur. */
export function chooseAudioRecordingFormat(): AudioRecordingFormat | null {
  if (typeof MediaRecorder === "undefined") return null;
  return (
    AUDIO_RECORDING_FORMATS.find((format) =>
      MediaRecorder.isTypeSupported(format.recorderMimeType),
    ) ?? null
  );
}

/** Durée maximale d’un enregistrement vocal avant arrêt automatique. */
export const ASSISTANT_RECORDING_MAX_MS = 60_000;
