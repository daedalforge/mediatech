// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AssistantBookResult,
  AssistantExternalBookResult,
  AssistantResponse,
} from "../../shared/api.js";
import type { LibraryApi } from "../api.js";
import type {
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionLike,
  SpeechRecognitionResultEventLike,
} from "../speech.js";
import { AssistantPanel } from "./AssistantPanel.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const BOOK: AssistantBookResult = {
  id: "b1",
  libraryId: "l2",
  libraryName: "Romans",
  title: "Le Dahlia noir",
  author: "James Ellroy",
  status: "to-read",
  rating: null,
  locationLabel: "Chambre › Étagère basse",
  loan: {
    direction: "lent",
    counterparty: "Camille",
    dueOn: "2027-01-10",
    returnedOn: null,
    state: "active",
  },
  reason: "polar",
};

const EXTERNAL: AssistantExternalBookResult = {
  id: "external-1",
  title: "Les Fourmis",
  author: "Bernard Werber",
  isbn: "9782253067377",
  description: "Un roman où les fourmis ont une civilisation.",
  tags: ["roman", "science-fiction"],
  cover: null,
  source: "Open Library",
  reason: "Hors bibliothèque",
};

function response(overrides: Partial<AssistantResponse> = {}): AssistantResponse {
  return {
    answer: "Le Dahlia noir est votre seul polar.",
    books: [BOOK],
    externalBooks: [],
    generatedBy: "local",
    scope: { libraryCount: 2, bookCount: 5 },
    ...overrides,
  };
}

function createApi(
  implementation: LibraryApi["askAssistant"] = vi.fn(async () => response()),
): { readonly api: LibraryApi; readonly askAssistant: LibraryApi["askAssistant"] } {
  return {
    api: { askAssistant: implementation } as unknown as LibraryApi,
    askAssistant: implementation,
  };
}

function deferred<T>(): { readonly promise: Promise<T>; readonly resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

async function renderPanel(api: LibraryApi, onOpenBook = vi.fn()) {
  const onAddExternalBook = vi.fn();
  render(
    <AssistantPanel
      open
      api={api}
      onClose={vi.fn()}
      onOpenBook={onOpenBook}
      onAddExternalBook={onAddExternalBook}
    />,
  );
  const dialog = await screen.findByRole("dialog", { name: "Le bibliothécaire" });
  const input = screen.getByLabelText("Votre question");
  return { dialog, input, onOpenBook, onAddExternalBook };
}

async function askByKeyboard(
  user: ReturnType<typeof userEvent.setup>,
  input: HTMLElement,
  question: string,
): Promise<void> {
  await user.type(input, question);
  await user.click(screen.getByRole("button", { name: "Envoyer la question" }));
}

describe("AssistantPanel", () => {
  it("affiche le panneau, son périmètre et focalise la question", async () => {
    const { api } = createApi();
    const { input, onOpenBook } = await renderPanel(api);
    expect(screen.getByText(/Je cherche dans toutes les bibliothèques/)).toBeInTheDocument();
    expect(
      screen.getByText("Bibliothèques accessibles et catalogues externes"),
    ).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(screen.getByRole("button", { name: "Envoyer la question" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Parler" })).not.toBeInTheDocument();
    expect(onOpenBook).not.toHaveBeenCalled();
  });

  it("envoie une question, montre l’attente puis les livres sourcés", async () => {
    const user = userEvent.setup();
    const pending = deferred<AssistantResponse>();
    const api = {
      askAssistant: vi.fn(() => pending.promise),
    } as unknown as LibraryApi;
    const { input, onOpenBook } = await renderPanel(api);
    await askByKeyboard(user, input, "Un polar");
    expect(
      await screen.findByText("Je cherche dans vos bibliothèques et les catalogues…"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Envoyer la question" })).toBeDisabled();
    act(() => pending.resolve(response()));
    expect(await screen.findByText("Le Dahlia noir est votre seul polar.")).toBeInTheDocument();
    expect(screen.getByText("2 bibliothèques · 5 livres")).toBeInTheDocument();
    expect(screen.getByText("Réponse locale")).toBeInTheDocument();
    expect(screen.getByText("À lire")).toBeInTheDocument();
    expect(screen.getByText("Chambre › Étagère basse")).toBeInTheDocument();
    expect(screen.getByText(/Prêté à Camille/)).toBeInTheDocument();
    const card = screen.getByRole("button", { name: /Le Dahlia noir/ });
    await user.click(card);
    expect(onOpenBook).toHaveBeenCalledWith("l2", "b1");
    expect(screen.queryByText("Je cherche dans vos livres…")).not.toBeInTheDocument();
  });

  it("utilise les suggestions et efface la conversation", async () => {
    const user = userEvent.setup();
    const askAssistant = vi.fn(async () => response());
    const { input } = await renderPanel({ askAssistant } as unknown as LibraryApi);
    await user.click(screen.getByRole("button", { name: "Un polar" }));
    expect(await screen.findByText("Le Dahlia noir est votre seul polar.")).toBeInTheDocument();
    expect(askAssistant).toHaveBeenCalledWith("Un polar");
    expect(input).toHaveValue("");
    expect(screen.getByRole("button", { name: "Effacer la conversation" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Effacer la conversation" }));
    expect(screen.queryByText("Le Dahlia noir est votre seul polar.")).not.toBeInTheDocument();
    expect(screen.getByText(/Je cherche dans toutes les bibliothèques/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Effacer la conversation" })).not.toBeInTheDocument();
  });

  it("affiche un livre hors bibliothèque et propose de l’ajouter", async () => {
    const user = userEvent.setup();
    const askAssistant = vi.fn(async () =>
      response({
        answer: "Les Fourmis est une notice externe.",
        books: [],
        externalBooks: [EXTERNAL],
      }),
    );
    const { input, onAddExternalBook } = await renderPanel({
      askAssistant,
    } as unknown as LibraryApi);
    await askByKeyboard(user, input, "Tu connais Les Fourmis ?");
    expect(await screen.findByText("Les Fourmis est une notice externe.")).toBeInTheDocument();
    expect(
      screen.getByText("Les Fourmis", { selector: ".assistant-book__title" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Hors bibliothèque")).toBeInTheDocument();
    expect(screen.getByText("Source : Open Library")).toBeInTheDocument();
    expect(screen.getByText("Un roman où les fourmis ont une civilisation.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Ajouter à ma bibliothèque/ }));
    expect(onAddExternalBook).toHaveBeenCalledWith(EXTERNAL);
  });

  it("signale une erreur, retire la question et la remet dans le champ", async () => {
    const user = userEvent.setup();
    const api = {
      askAssistant: vi.fn(async () => {
        throw new Error("Le serveur ne répond pas.");
      }),
    } as unknown as LibraryApi;
    const { input } = await renderPanel(api);
    await askByKeyboard(user, input, "Un polar");
    expect(await screen.findByRole("alert")).toHaveTextContent("Le serveur ne répond pas.");
    expect(input).toHaveValue("Un polar");
    expect(screen.queryByText("Un polar", { selector: ".assistant-bubble__text" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Effacer la conversation" })).not.toBeInTheDocument();
  });

  it("gère la dictée vocale, l’envoi automatique et les sessions successives", async () => {
    const user = userEvent.setup();
    const instances: FakeRecognition[] = [];
    class FakeRecognition implements SpeechRecognitionLike {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: SpeechRecognitionLike["onresult"] = null;
      onerror: SpeechRecognitionLike["onerror"] = null;
      onend: SpeechRecognitionLike["onend"] = null;
      readonly start = vi.fn();
      readonly stop = vi.fn();

      constructor() {
        instances.push(this);
      }

      emit(transcript: string): void {
        this.onresult?.({ results: resultList(transcript) } as SpeechRecognitionResultEventLike);
        this.onend?.();
      }
    }
    vi.stubGlobal("SpeechRecognition", FakeRecognition);
    const askAssistant = vi.fn(async () => response());
    await renderPanel({ askAssistant } as unknown as LibraryApi);
    const mic = screen.getByRole("button", { name: "Parler" });
    await user.click(mic);
    const instance = instances[0];
    if (!instance) throw new Error("Reconnaissance vocale non créée.");
    expect(instance.lang).toBe("fr-FR");
    expect(instance.onresult).not.toBeNull();
    expect(screen.getByRole("button", { name: "J’écoute…" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    act(() => instance.emit("Un polar"));
    expect(await screen.findByText("Le Dahlia noir est votre seul polar.")).toBeInTheDocument();
    expect(askAssistant).toHaveBeenCalledWith("Un polar");
    expect(instance.stop).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Parler" })).toHaveAttribute("aria-pressed", "false");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Parler" })).toBeEnabled(),
    );
    await user.click(screen.getByRole("button", { name: "Parler" }));
    const second = instances[1];
    if (!second) throw new Error("La deuxième reconnaissance vocale n’a pas démarré.");
    expect(second).not.toBe(instance);
    expect(second.start).toHaveBeenCalledTimes(1);
    act(() => second.emit("Quels livres sont prêtés ?"));
    await waitFor(() => expect(askAssistant).toHaveBeenCalledTimes(2));
    expect(askAssistant).toHaveBeenLastCalledWith("Quels livres sont prêtés ?");
    expect(second.stop).toHaveBeenCalledTimes(1);
  });

  it("enregistre puis transcrit la dictée sur iOS, deux fois de suite", async () => {
    const user = userEvent.setup();
    const trackStop = vi.fn();
    const getUserMedia = vi.fn(async () => ({
      getTracks: () => [{ stop: trackStop }],
    }));
    vi.stubGlobal("navigator", {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15",
      maxTouchPoints: 5,
      mediaDevices: { getUserMedia },
    });
    const recorders: FakeMediaRecorder[] = [];
    class FakeMediaRecorder {
      static readonly isTypeSupported = vi.fn(() => true);
      state: "inactive" | "recording" = "inactive";
      ondataavailable: ((event: { readonly data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readonly start = vi.fn();
      readonly stop = vi.fn();
      readonly stream: unknown;
      readonly options: { readonly mimeType?: string };

      constructor(stream: unknown, options: { readonly mimeType?: string }) {
        this.stream = stream;
        this.options = options;
        recorders.push(this);
        this.start.mockImplementation(() => {
          this.state = "recording";
        });
        this.stop.mockImplementation(() => {
          this.state = "inactive";
          this.ondataavailable?.({
            data: new Blob(["audio"], { type: this.options.mimeType ?? "" }),
          });
          this.onstop?.();
        });
      }
    }
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    const getAssistantTranscription = vi.fn(async () => ({ available: true }));
    const transcribeAssistantAudio = vi.fn(
      async (_audio: Blob, _contentType: string) => ({ text: "Un polar" }),
    );
    const askAssistant = vi.fn(async () => response());
    const api = {
      askAssistant,
      getAssistantTranscription,
      transcribeAssistantAudio,
    } as unknown as LibraryApi;

    await renderPanel(api);
    const mic = await screen.findByRole("button", { name: "Parler" });
    await user.click(mic);
    expect(await screen.findByRole("button", { name: "Arrêter" })).toBeVisible();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(getAssistantTranscription).toHaveBeenCalledTimes(1);
    const first = recorders[0];
    if (!first) throw new Error("Enregistreur audio absent.");
    expect(first.options.mimeType).toBe("audio/mp4");
    await user.click(screen.getByRole("button", { name: "Arrêter" }));
    await waitFor(() => expect(transcribeAssistantAudio).toHaveBeenCalledTimes(1));
    expect(transcribeAssistantAudio.mock.calls[0]?.[0]).toBeInstanceOf(Blob);
    expect(transcribeAssistantAudio.mock.calls[0]?.[1]).toBe("audio/mp4");
    expect(await screen.findByText("Le Dahlia noir est votre seul polar.")).toBeInTheDocument();
    expect(askAssistant).toHaveBeenCalledWith("Un polar");
    expect(first.stop).toHaveBeenCalledTimes(1);
    expect(trackStop).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Parler" })).toBeEnabled(),
    );

    await user.click(screen.getByRole("button", { name: "Parler" }));
    expect(await screen.findByRole("button", { name: "Arrêter" })).toBeVisible();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    const second = recorders[1];
    if (!second) throw new Error("Deuxième enregistreur audio absent.");
    expect(second).not.toBe(first);
    await user.click(screen.getByRole("button", { name: "Arrêter" }));
    await waitFor(() => expect(transcribeAssistantAudio).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(askAssistant).toHaveBeenCalledTimes(2));
    expect(askAssistant).toHaveBeenLastCalledWith("Un polar");
    expect(second.stop).toHaveBeenCalledTimes(1);
  });

  it("explique un microphone refusé pour l’enregistrement sur iOS", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("navigator", {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15",
      maxTouchPoints: 5,
      mediaDevices: {
        getUserMedia: vi.fn(async () => {
          throw new Error("Permission refusée.");
        }),
      },
    });
    class FakeMediaRecorder {
      static readonly isTypeSupported = () => true;
    }
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    const askAssistant = vi.fn(async () => response());
    const transcribeAssistantAudio = vi.fn(async () => ({ text: "Un polar" }));
    const api = {
      askAssistant,
      getAssistantTranscription: vi.fn(async () => ({ available: true })),
      transcribeAssistantAudio,
    } as unknown as LibraryApi;

    await renderPanel(api);
    await user.click(await screen.findByRole("button", { name: "Parler" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Le microphone n’est pas accessible",
    );
    expect(transcribeAssistantAudio).not.toHaveBeenCalled();
    expect(askAssistant).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Parler" })).toBeEnabled();
  });

  it("explique une erreur de dictée", async () => {
    const user = userEvent.setup();
    const instances: FakeRecognition[] = [];
    class FakeRecognition implements SpeechRecognitionLike {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: SpeechRecognitionLike["onresult"] = null;
      onerror: SpeechRecognitionLike["onerror"] = null;
      onend: SpeechRecognitionLike["onend"] = null;
      readonly start = vi.fn();
      readonly stop = vi.fn();

      constructor() {
        instances.push(this);
      }

      fail(code: string): void {
        this.onerror?.({ error: code } as SpeechRecognitionErrorEventLike);
      }
    }
    vi.stubGlobal("SpeechRecognition", FakeRecognition);
    await renderPanel(createApi().api);
    await user.click(screen.getByRole("button", { name: "Parler" }));
    const instance = instances[0];
    if (!instance) throw new Error("Reconnaissance vocale non créée.");
    act(() => instance.fail("no-speech"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Je n’ai rien entendu");
    expect(screen.getByRole("button", { name: "Parler" })).toHaveAttribute("aria-pressed", "false");
  });

  it("lit la réponse à voix haute et s’arrête à la fin", async () => {
    const user = userEvent.setup();
    const utterances: FakeUtterance[] = [];
    class FakeUtterance {
      readonly text: string;
      lang = "";
      rate = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;

      constructor(text: string) {
        this.text = text;
        utterances.push(this);
      }
    }
    const synth = { getVoices: () => [], cancel: vi.fn(), speak: vi.fn() };
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    vi.stubGlobal("speechSynthesis", synth);
    const { input } = await renderPanel({
      askAssistant: vi.fn(async () => response({ externalBooks: [EXTERNAL] })),
    } as unknown as LibraryApi);
    await askByKeyboard(user, input, "Un polar");
    expect(await screen.findByText("Le Dahlia noir est votre seul polar.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Écouter la réponse" }));
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.speak).toHaveBeenCalledWith(utterances[0]);
    expect(utterances[0]?.text).toContain("Le Dahlia noir est votre seul polar.");
    expect(utterances[0]?.text).toContain("Le Dahlia noir, de James Ellroy");
    expect(utterances[0]?.text).toContain("Les Fourmis, de Bernard Werber");
    expect(screen.getByRole("button", { name: "Arrêter la lecture" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    act(() => utterances[0]?.onend?.());
    expect(await screen.findByRole("button", { name: "Écouter la réponse" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});

function resultList(transcript: string): SpeechRecognitionResultEventLike["results"] {
  return {
    length: 1,
    item(index: number) {
      if (index !== 0) return null;
      return {
        length: 1,
        item(alternativeIndex: number) {
          return alternativeIndex === 0 ? { transcript } : null;
        },
      };
    },
  } as unknown as SpeechRecognitionResultEventLike["results"];
}
