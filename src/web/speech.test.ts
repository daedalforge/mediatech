// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cancelSpeech,
  createFrenchSpeech,
  firstSpeechTranscript,
  getSpeechRecognition,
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
