// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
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
  type SpeechRecognitionResultEventLike,
} from "./speech.js";

class FakeUtterance {
  readonly text: string;
  lang = "";
  rate = 1;
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function resultEvent(transcripts: readonly string[]): SpeechRecognitionResultEventLike {
  const results = {
    length: transcripts.length,
    item(index: number) {
      const transcript = transcripts[index];
      if (transcript === undefined) return null;
      return {
        length: 1,
        item(alternativeIndex: number) {
          return alternativeIndex === 0 ? { transcript } : null;
        },
      };
    },
  };
  return { results } as unknown as SpeechRecognitionResultEventLike;
}

describe("reconnaissance vocale", () => {
  it("retourne le constructeur disponible et ignore l’absence", () => {
    vi.stubGlobal("webkitSpeechRecognition", undefined);
    vi.stubGlobal("SpeechRecognition", undefined);
    expect(getSpeechRecognition()).toBeNull();

    class FakeRecognition {}
    vi.stubGlobal("SpeechRecognition", FakeRecognition);
    expect(getSpeechRecognition()).toBe(FakeRecognition);

    vi.stubGlobal("SpeechRecognition", undefined);
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    expect(getSpeechRecognition()).toBe(FakeRecognition);
  });

  it("extrait la première transcription non vide", () => {
    expect(firstSpeechTranscript(resultEvent(["  ", "Un polar"]))).toBe("Un polar");
    expect(firstSpeechTranscript(resultEvent([]))).toBe("");
    expect(firstSpeechTranscript(resultEvent(["  "]))).toBe("");
  });
});

describe("synthèse vocale", () => {
  it("signale l’absence de support", () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("speechSynthesis", undefined);
    vi.stubGlobal("SpeechSynthesisUtterance", undefined);
    expect(speechSynthesisSupported()).toBe(false);
    expect(createFrenchSpeech("Bonjour")).toBeNull();
    expect(() => cancelSpeech()).not.toThrow();
  });

  it("prépare une phrase en français avec une voix française", () => {
    const english = { lang: "en-US" };
    const french = { lang: "fr-FR" };
    const synth = {
      getVoices: vi.fn(() => [english, french]),
      cancel: vi.fn(),
      speak: vi.fn(),
    };
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    vi.stubGlobal("speechSynthesis", synth);
    expect(speechSynthesisSupported()).toBe(true);
    const utterance = createFrenchSpeech("Bonjour") as unknown as FakeUtterance;
    expect(utterance).toBeInstanceOf(FakeUtterance);
    expect(utterance.text).toBe("Bonjour");
    expect(utterance.lang).toBe("fr-FR");
    expect(utterance.rate).toBe(0.98);
    expect(utterance.voice).toBe(french);
    cancelSpeech();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
  });

  it("fonctionne sans voix française", () => {
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [{ lang: "en-US" }],
      cancel: vi.fn(),
      speak: vi.fn(),
    });
    const utterance = createFrenchSpeech("Bonjour") as unknown as FakeUtterance;
    expect(utterance.voice).toBeNull();
  });
});

describe("enregistrement audio", () => {
  it("reconnaît les iPhone, iPad et Mac tactiles", () => {
    vi.stubGlobal("navigator", {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15",
      maxTouchPoints: 5,
    });
    expect(isIosBrowser()).toBe(true);
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      maxTouchPoints: 0,
    });
    expect(isIosBrowser()).toBe(false);
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (iPad; CPU OS 27_3 like Mac OS X)",
      maxTouchPoints: 5,
    });
    expect(isIosBrowser()).toBe(true);
  });

  it("choisit le premier format accepté et signale l'absence d'enregistrement", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: (type: string) => type.startsWith("audio/webm"),
    });
    expect(chooseAudioRecordingFormat()).toEqual({
      recorderMimeType: "audio/webm;codecs=opus",
      contentType: "audio/webm",
    });

    vi.stubGlobal("MediaRecorder", { isTypeSupported: () => false });
    expect(chooseAudioRecordingFormat()).toBeNull();

    vi.stubGlobal("MediaRecorder", undefined);
    expect(chooseAudioRecordingFormat()).toBeNull();
    expect(ASSISTANT_RECORDING_MAX_MS).toBe(60_000);
  });

  it("exige getUserMedia et MediaRecorder", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: () => true,
    });
    vi.stubGlobal("navigator", {
      userAgent: "Test",
      maxTouchPoints: 0,
      mediaDevices: { getUserMedia: vi.fn() },
    });
    expect(browserAudioRecordingSupported()).toBe(true);

    vi.stubGlobal("navigator", {
      userAgent: "Test",
      maxTouchPoints: 0,
      mediaDevices: {},
    });
    expect(browserAudioRecordingSupported()).toBe(false);
    vi.stubGlobal("MediaRecorder", undefined);
    vi.stubGlobal("navigator", {
      userAgent: "Test",
      maxTouchPoints: 0,
      mediaDevices: { getUserMedia: vi.fn() },
    });
    expect(browserAudioRecordingSupported()).toBe(false);
  });
});
