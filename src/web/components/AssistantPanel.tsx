import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { ASSISTANT_QUESTION_MAX_LENGTH } from "../../domain/assistant.js";
import { READING_STATUS_LABELS } from "../../domain/types.js";
import type {
  AssistantBookResult,
  AssistantExternalBookResult,
  AssistantResponse,
} from "../../shared/api.js";
import type { AssistantAudioContentType } from "../../shared/assistant.js";
import type { LibraryApi } from "../api.js";
import { coverPalette, monogram, plural, statusKey, toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";
import {
  ASSISTANT_RECORDING_MAX_MS,
  browserAudioRecordingSupported,
  cancelSpeech,
  chooseAudioRecordingFormat,
  createFrenchSpeech,
  firstSpeechTranscript,
  getSpeechRecognition,
  isIosBrowser,
  speechSynthesisSupported,
  type SpeechRecognitionLike,
} from "../speech.js";
import { Drawer } from "./Drawer.js";
import { LoanBadge } from "./LoanBadge.js";

interface AssistantPanelProps {
  readonly open: boolean;
  readonly api: LibraryApi;
  readonly onClose: () => void;
  readonly onOpenBook: (libraryId: string, bookId: string) => void;
  readonly onAddExternalBook: (book: AssistantExternalBookResult) => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
  readonly bottomNav?: ReactNode | undefined;
}

type ChatMessage =
  | { readonly id: number; readonly role: "user"; readonly text: string }
  | { readonly id: number; readonly role: "assistant"; readonly response: AssistantResponse };

const SUGGESTIONS = [
  "Que me conseilles-tu ?",
  "Qu’est-ce que je lis en ce moment ?",
  "Quels livres sont prêtés ?",
  "Un polar",
] as const;

function voiceErrorMessage(code: string): string | null {
  switch (code) {
    case "aborted":
      return null;
    case "not-allowed":
    case "service-not-allowed":
      return "Le microphone est bloqué. Autorisez-le dans votre navigateur ou écrivez votre question.";
    case "no-speech":
      return "Je n’ai rien entendu. Réessayez ou écrivez votre question.";
    case "audio-capture":
      return "Aucun microphone n’est disponible.";
    case "network":
      return "La dictée a besoin du réseau du navigateur. Écrivez votre question.";
    default:
      return "La dictée n’a pas fonctionné. Vous pouvez écrire votre question.";
  }
}

function AssistantBookCard({
  book,
  onOpen,
}: {
  readonly book: AssistantBookResult;
  readonly onOpen: (libraryId: string, bookId: string) => void;
}) {
  const palette = coverPalette({ title: book.title, author: book.author, cover: null });
  return (
    <li>
      <button
        className="assistant-book"
        type="button"
        onClick={() => onOpen(book.libraryId, book.id)}
      >
        <span
          className="assistant-book__cover"
          style={{ background: palette.bg, color: palette.fg }}
          aria-hidden="true"
        >
          {monogram(book.title)}
        </span>
        <span className="assistant-book__main">
          <span className="assistant-book__title">{book.title}</span>
          {book.author ? <span className="assistant-book__author">{book.author}</span> : null}
          <span className="assistant-book__library">
            <Icon name="i-book" />
            <span>{book.libraryName}</span>
          </span>
          {book.reason ? <span className="assistant-book__reason">{book.reason}</span> : null}
          <span className="assistant-book__meta">
            <span className={`assistant-status assistant-status--${statusKey(book.status)}`}>
              {READING_STATUS_LABELS[book.status]}
            </span>
            {book.locationLabel ? (
              <span className="assistant-book__location">
                <Icon name="i-pin" />
                <span>{book.locationLabel}</span>
              </span>
            ) : (
              <span className="assistant-book__location assistant-book__location--empty">
                Non rangé
              </span>
            )}
            {book.loan ? <LoanBadge loan={book.loan} /> : null}
          </span>
        </span>
        <Icon name="i-arrow-right" className="icon assistant-book__arrow" />
        <span className="sr-only">Ouvrir la fiche</span>
      </button>
    </li>
  );
}

function AssistantExternalCard({
  book,
  onAdd,
}: {
  readonly book: AssistantExternalBookResult;
  readonly onAdd: (book: AssistantExternalBookResult) => void;
}) {
  const palette = coverPalette({ title: book.title, author: book.author, cover: null });
  return (
    <li>
      <article className="assistant-book assistant-book--external">
        <span
          className="assistant-book__cover"
          style={{ background: palette.bg, color: palette.fg }}
          aria-hidden="true"
        >
          {monogram(book.title)}
        </span>
        <span className="assistant-book__main">
          <span className="assistant-book__title">{book.title}</span>
          {book.author ? <span className="assistant-book__author">{book.author}</span> : null}
          <span className="assistant-book__library">
            <Icon name="i-book" />
            <span>Hors bibliothèque</span>
          </span>
          <span className="assistant-book__source">Source : {book.source}</span>
          {book.reason && book.reason !== "Hors bibliothèque" ? (
            <span className="assistant-book__reason">{book.reason}</span>
          ) : null}
          {book.description ? (
            <span className="assistant-book__description">{book.description}</span>
          ) : null}
          <button
            className="btn btn--secondary btn--small assistant-book__add"
            type="button"
            aria-label={`Ajouter à ma bibliothèque : ${book.title}`}
            onClick={() => onAdd(book)}
          >
            <Icon name="i-plus" />
            <span>Ajouter à ma bibliothèque</span>
          </button>
        </span>
      </article>
    </li>
  );
}

function AssistantAnswer({
  message,
  speaking,
  synthesisAvailable,
  onSpeak,
  onOpenBook,
  onAddExternalBook,
}: {
  readonly message: ChatMessage & { readonly role: "assistant" };
  readonly speaking: boolean;
  readonly synthesisAvailable: boolean;
  readonly onSpeak: () => void;
  readonly onOpenBook: (libraryId: string, bookId: string) => void;
  readonly onAddExternalBook: (book: AssistantExternalBookResult) => void;
}) {
  const { response } = message;
  const scope = `${plural(response.scope.libraryCount, "bibliothèque", "bibliothèques")} · ${plural(response.scope.bookCount, "livre", "livres")}`;
  return (
    <div
      className="assistant-message assistant-message--assistant"
      data-message-id={message.id}
    >
      <span className="assistant-avatar" aria-hidden="true">
        <Icon name="i-sparkle" />
      </span>
      <div className="assistant-message__body">
        <div className="assistant-bubble">
          <p className="assistant-bubble__text">{response.answer}</p>
        </div>
        {response.books.length > 0 ? (
          <ul className="assistant-books" aria-label="Livres cités">
            {response.books.map((book) => (
              <AssistantBookCard
                key={`${book.libraryId}:${book.id}`}
                book={book}
                onOpen={onOpenBook}
              />
            ))}
          </ul>
        ) : null}
        {response.externalBooks.length > 0 ? (
          <ul className="assistant-books assistant-books--external" aria-label="Livres hors bibliothèque">
            {response.externalBooks.map((book) => (
              <AssistantExternalCard
                key={book.id}
                book={book}
                onAdd={onAddExternalBook}
              />
            ))}
          </ul>
        ) : null}
        <div className="assistant-answer__foot">
          <span className="assistant-scope">
            <Icon name="i-lock" />
            <span>{scope}</span>
          </span>
          <span className={`assistant-mode assistant-mode--${response.generatedBy}`}>
            {response.generatedBy === "model" ? "Réponse IA" : "Réponse locale"}
          </span>
          {synthesisAvailable ? (
            <button
              className="assistant-listen"
              type="button"
              aria-pressed={speaking}
              onClick={onSpeak}
            >
              <Icon name="i-speaker" />
              <span>{speaking ? "Arrêter la lecture" : "Écouter la réponse"}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Panneau conversationnel de l'assistant. La conversation reste en mémoire
 * pendant la session, n'est jamais stockée côté serveur et peut être effacée.
 */
export function AssistantPanel({
  open,
  api,
  onClose,
  onOpenBook,
  onAddExternalBook,
  returnFocusRef,
  bottomNav,
}: AssistantPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [serverTranscriptionAvailable, setServerTranscriptionAvailable] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<number | null>(null);
  const titleId = useId();
  const inputId = useId();
  const conversationRef = useRef<HTMLDivElement>(null);
  const nextIdRef = useRef(0);
  const busyRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContentTypeRef = useRef<AssistantAudioContentType | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const startingRecordingRef = useRef(false);
  const openRef = useRef(open);
  const mountedRef = useRef(true);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const scrollTargetRef = useRef<number | null>(null);
  const sendRef = useRef<(value: string) => Promise<void>>(async () => {});
  const synthesisAvailable = speechSynthesisSupported();
  const recognitionAvailable = getSpeechRecognition() !== null;
  const serverTranscriptionEnabled =
    isIosBrowser() &&
    serverTranscriptionAvailable &&
    browserAudioRecordingSupported() &&
    chooseAudioRecordingFormat() !== null;
  const voiceAvailable = recognitionAvailable || serverTranscriptionEnabled;

  const stopListening = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        // La reconnaissance est déjà arrêtée.
      }
    }
    setListening(false);
  }, []);

  const clearRecordingTimer = useCallback(() => {
    if (recordingTimerRef.current === null) return;
    window.clearTimeout(recordingTimerRef.current);
    recordingTimerRef.current = null;
  }, []);

  const releaseMediaStream = useCallback(() => {
    const stream = mediaStreamRef.current;
    mediaStreamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
  }, []);

  const cancelServerRecording = useCallback(() => {
    clearRecordingTimer();
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      try {
        recorder.stop();
      } catch {
        // L'enregistreur est déjà arrêté.
      }
    }
    releaseMediaStream();
    audioChunksRef.current = [];
    audioContentTypeRef.current = null;
    startingRecordingRef.current = false;
    setRecording(false);
  }, [clearRecordingTimer, releaseMediaStream]);

  const stopServerRecording = (): void => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    try {
      recorder.stop();
    } catch {
      cancelServerRecording();
      setError("L’enregistrement audio n’a pas pu s’arrêter. Réessayez ou écrivez votre question.");
    }
  };

  const finishServerRecording = async (): Promise<void> => {
    clearRecordingTimer();
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    releaseMediaStream();
    const chunks = audioChunksRef.current;
    audioChunksRef.current = [];
    const contentType = audioContentTypeRef.current;
    audioContentTypeRef.current = null;
    setRecording(false);
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
    }
    if (chunks.length === 0 || contentType === null) {
      if (mountedRef.current) {
        setError("Je n’ai rien entendu. Réessayez ou écrivez votre question.");
      }
      return;
    }
    const audio = new Blob(chunks, { type: contentType });
    if (audio.size === 0) {
      if (mountedRef.current) {
        setError("Je n’ai rien entendu. Réessayez ou écrivez votre question.");
      }
      return;
    }
    if (mountedRef.current) setTranscribing(true);
    try {
      const result = await api.transcribeAssistantAudio(audio, contentType);
      if (!mountedRef.current || !openRef.current) return;
      const transcript = result.text.trim();
      if (transcript === "") {
        setError("Je n’ai rien entendu. Réessayez ou écrivez votre question.");
        return;
      }
      void sendRef.current(transcript);
    } catch (caught) {
      if (mountedRef.current && openRef.current) {
        setError(
          toErrorMessage(
            caught,
            "La transcription audio n’a pas abouti. Réessayez ou écrivez votre question.",
          ),
        );
      }
    } finally {
      if (mountedRef.current) setTranscribing(false);
    }
  };

  const startServerRecording = async (): Promise<void> => {
    if (startingRecordingRef.current || busyRef.current) return;
    const format = chooseAudioRecordingFormat();
    const mediaDevices = navigator.mediaDevices;
    if (
      format === null ||
      mediaDevices === undefined ||
      typeof mediaDevices.getUserMedia !== "function"
    ) {
      setError("L’enregistrement audio n’est pas disponible dans ce navigateur.");
      return;
    }
    startingRecordingRef.current = true;
    try {
      const stream = await mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || !openRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        startingRecordingRef.current = false;
        return;
      }
      const recorder = new MediaRecorder(stream, { mimeType: format.recorderMimeType });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      audioContentTypeRef.current = format.contentType;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        cancelServerRecording();
        setError(
          "L’enregistrement audio a échoué. Réessayez ou écrivez votre question.",
        );
      };
      recorder.onstop = () => {
        void finishServerRecording();
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      startingRecordingRef.current = false;
      setRecording(true);
      setError("");
      recordingTimerRef.current = window.setTimeout(
        () => stopServerRecording(),
        ASSISTANT_RECORDING_MAX_MS,
      );
    } catch {
      startingRecordingRef.current = false;
      releaseMediaStream();
      setRecording(false);
      setError(
        "Le microphone n’est pas accessible. Autorisez-le dans votre navigateur ou écrivez votre question.",
      );
    }
  };

  const ask = useCallback(
    async (raw: string): Promise<void> => {
      const query = raw.trim();
      if (query === "" || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError("");
      setQuestion("");
      cancelSpeech();
      utteranceRef.current = null;
      setSpeakingMessageId(null);
      const userMessageId = ++nextIdRef.current;
      setMessages((current) => [...current, { id: userMessageId, role: "user", text: query }]);
      try {
        const response = await api.askAssistant(query);
        const assistantId = ++nextIdRef.current;
        scrollTargetRef.current = assistantId;
        setMessages((current) => [
          ...current,
          { id: assistantId, role: "assistant", response },
        ]);
      } catch (caught) {
        setMessages((current) => current.filter((message) => message.id !== userMessageId));
        setQuestion(query);
        setError(toErrorMessage(caught, "Le bibliothécaire n’a pas pu répondre."));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [api],
  );

  useEffect(() => {
    sendRef.current = ask;
  }, [ask]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!isIosBrowser()) return;
    const getCapability = api.getAssistantTranscription;
    if (typeof getCapability !== "function") return;
    let cancelled = false;
    void getCapability()
      .then((capability) => {
        if (!cancelled) setServerTranscriptionAvailable(capability.available);
      })
      .catch(() => {
        if (!cancelled) setServerTranscriptionAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  useEffect(() => {
    if (open) return;
    stopListening();
    cancelServerRecording();
    cancelSpeech();
    utteranceRef.current = null;
    setSpeakingMessageId(null);
    scrollTargetRef.current = null;
  }, [open, stopListening, cancelServerRecording]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopListening();
      cancelServerRecording();
      cancelSpeech();
      utteranceRef.current = null;
    };
  }, [stopListening, cancelServerRecording]);

  useEffect(() => {
    if (!open) return;
    const container = conversationRef.current;
    if (!container) return;
    const targetId = scrollTargetRef.current;
    if (targetId !== null) {
      scrollTargetRef.current = null;
      const target = container.querySelector<HTMLElement>(`[data-message-id="${targetId}"]`);
      if (target) {
        const delta = target.getBoundingClientRect().top - container.getBoundingClientRect().top;
        container.scrollTop += delta - 8;
        return;
      }
    }
    container.scrollTop = container.scrollHeight;
  }, [messages, open]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (recording || transcribing) return;
    stopListening();
    void ask(question);
  };

  const handleSuggestion = (suggestion: string): void => {
    if (recording || transcribing) return;
    stopListening();
    void ask(suggestion);
  };

  const handleMic = (): void => {
    if (recording) {
      stopServerRecording();
      return;
    }
    if (startingRecordingRef.current || transcribing) return;
    if (listening) {
      stopListening();
      return;
    }
    if (busyRef.current) return;
    cancelSpeech();
    utteranceRef.current = null;
    setSpeakingMessageId(null);
    if (serverTranscriptionEnabled) {
      void startServerRecording();
      return;
    }
    const Recognition = getSpeechRecognition();
    if (!Recognition) return;
    try {
      const recognition = new Recognition();
      recognition.lang = "fr-FR";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        if (recognitionRef.current !== recognition) return;
        const transcript = firstSpeechTranscript(event);
        if (transcript === "") {
          stopListening();
          setError("Je n’ai rien entendu. Réessayez ou écrivez votre question.");
          return;
        }
        // Safari iOS peut laisser la session de reconnaissance ouverte après le résultat.
        stopListening();
        void sendRef.current(transcript);
      };
      recognition.onerror = (event) => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        setListening(false);
        const message = voiceErrorMessage(event.error);
        if (message !== null) setError(message);
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        setListening(false);
      };
      recognitionRef.current = recognition;
      recognition.start();
      setError("");
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setError("La dictée n’a pas pu démarrer. Vous pouvez écrire votre question.");
    }
  };

  const handleSpeak = (message: ChatMessage & { readonly role: "assistant" }): void => {
    stopListening();
    cancelServerRecording();
    if (speakingMessageId === message.id) {
      cancelSpeech();
      utteranceRef.current = null;
      setSpeakingMessageId(null);
      return;
    }
    cancelSpeech();
    utteranceRef.current = null;
    const titles = [...message.response.books, ...message.response.externalBooks]
      .map((book) => `${book.title}, de ${book.author}`)
      .join(" ; ");
    const utterance = createFrenchSpeech(
      `${message.response.answer}${titles ? ` Livres cités : ${titles}.` : ""}`,
    );
    if (utterance === null) return;
    utterance.onend = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        setSpeakingMessageId(null);
      }
    };
    utterance.onerror = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        setSpeakingMessageId(null);
      }
    };
    utteranceRef.current = utterance;
    setSpeakingMessageId(message.id);
    window.speechSynthesis.speak(utterance);
  };

  const clearConversation = (): void => {
    if (busyRef.current || recording || transcribing) return;
    stopListening();
    cancelServerRecording();
    cancelSpeech();
    utteranceRef.current = null;
    setSpeakingMessageId(null);
    setMessages([]);
    setError("");
    setQuestion("");
  };

  const voicePressed = listening || recording;
  const voiceLabel = transcribing
    ? "Transcription…"
    : recording
      ? "Arrêter"
      : listening
        ? "J’écoute…"
        : "Parler";
  const voiceHint = transcribing
    ? "Transcription de l’enregistrement en cours…"
    : recording
      ? "Enregistrement en cours : touchez « Arrêter » pour transcrire."
      : serverTranscriptionEnabled
        ? "La dictée enregistre l’audio puis le fait transcrire par le service configuré."
        : recognitionAvailable
          ? "La dictée utilise le microphone de votre navigateur."
          : "La dictée n’est pas disponible dans ce navigateur ; écrivez votre question.";

  return (
    <Drawer
      open={open}
      className={`panel assistant-panel${bottomNav ? " assistant-panel--with-nav" : ""}`}
      labelledBy={titleId}
      focusKey={open ? "assistant" : null}
      onClose={onClose}
      {...(returnFocusRef ? { returnFocusRef } : {})}
    >
      <div className="assistant-panel__head">
        <div className="assistant-panel__id">
          <span className="assistant-avatar" aria-hidden="true">
            <Icon name="i-sparkle" />
          </span>
          <div className="assistant-panel__heading">
            <h2 className="assistant-panel__title" id={titleId}>
              Le bibliothécaire
            </h2>
            <p className="assistant-panel__scope">
              <Icon name="i-book" />
              <span>Bibliothèques accessibles et catalogues externes</span>
            </p>
          </div>
        </div>
        <div className="assistant-panel__actions">
          {messages.length > 0 ? (
            <button
              className="btn btn--quiet btn--small assistant-panel__clear"
              type="button"
              onClick={clearConversation}
              disabled={busy || recording || transcribing}
              aria-label="Effacer la conversation"
            >
              <Icon name="i-trash" />
              <span>Effacer</span>
            </button>
          ) : null}
          <button
            className="icon-btn"
            type="button"
            onClick={onClose}
            aria-label="Fermer le bibliothécaire"
          >
            <Icon name="i-x" />
          </button>
        </div>
      </div>

      <div
        className="assistant-messages"
        ref={conversationRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation avec le bibliothécaire"
        aria-busy={busy}
      >
        <div className="assistant-message assistant-message--assistant">
          <span className="assistant-avatar" aria-hidden="true">
            <Icon name="i-sparkle" />
          </span>
          <div className="assistant-message__body">
            <div className="assistant-bubble">
              <p className="assistant-bubble__text">
                Bonjour. Je cherche dans toutes les bibliothèques auxquelles vous avez accès et,
                pour les livres absents, dans les catalogues externes. Demandez-moi un titre, un
                auteur, une envie, un statut, ou décrivez un personnage ou une intrigue. Vos avis
                et notes personnelles ne sont jamais envoyés à un fournisseur IA.
              </p>
            </div>
          </div>
        </div>
        {messages.map((message) =>
          message.role === "user" ? (
            <div
              className="assistant-message assistant-message--user"
              key={message.id}
              data-message-id={message.id}
            >
              <div className="assistant-message__body">
                <div className="assistant-bubble">
                  <p className="assistant-bubble__text">{message.text}</p>
                </div>
              </div>
            </div>
          ) : (
            <AssistantAnswer
              key={message.id}
              message={message}
              speaking={speakingMessageId === message.id}
              synthesisAvailable={synthesisAvailable}
              onSpeak={() => handleSpeak(message)}
              onOpenBook={onOpenBook}
              onAddExternalBook={onAddExternalBook}
            />
          ),
        )}
        {busy ? (
          <div className="assistant-thinking" role="status">
            <span className="assistant-thinking__dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>Je cherche dans vos bibliothèques et les catalogues…</span>
          </div>
        ) : null}
      </div>

      <div className="assistant-suggestions" aria-label="Exemples de questions">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            className="assistant-suggestion"
            type="button"
            onClick={() => handleSuggestion(suggestion)}
            disabled={busy || recording || transcribing}
          >
            {suggestion}
          </button>
        ))}
      </div>

      {error ? (
        <p className="assistant-error" role="alert">
          {error}
        </p>
      ) : null}

      <form className="assistant-composer" onSubmit={handleSubmit}>
        <div className="assistant-composer__row">
          <label className="sr-only" htmlFor={inputId}>
            Votre question
          </label>
          <input
            className="assistant-input"
            id={inputId}
            data-autofocus
            type="text"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={ASSISTANT_QUESTION_MAX_LENGTH}
            placeholder="Décrivez ce que vous cherchez…"
            autoComplete="off"
            disabled={busy || recording || transcribing}
          />
          {voiceAvailable ? (
            <button
              className="assistant-mic"
              type="button"
              aria-pressed={voicePressed}
              onClick={handleMic}
              disabled={busy || transcribing}
            >
              <Icon name="i-mic" />
              <span>{voiceLabel}</span>
            </button>
          ) : null}
          <button
            className="assistant-send"
            type="submit"
            aria-label="Envoyer la question"
            disabled={busy || recording || transcribing || question.trim() === ""}
          >
            <Icon name="i-send" />
          </button>
        </div>
        <p className="assistant-composer__hint">{voiceHint}</p>
      </form>
      {bottomNav}
    </Drawer>
  );
}
