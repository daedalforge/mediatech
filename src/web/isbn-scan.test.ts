// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IScannerControls } from "@zxing/browser";
import type { Mock } from "vitest";
import { scannerErrorMessage, startIsbnScanner } from "./isbn-scan.js";

type ScanCallback = (
  result: { getBarcodeFormat: () => string; getText: () => string } | undefined,
  error: unknown,
  controls: IScannerControls,
) => void;

const zxing = vi.hoisted(() => ({
  decodeFromConstraints: vi.fn(),
  readers: [] as Array<{ possibleFormats: string[] }>,
}));

vi.mock("@zxing/browser", () => {
  class BrowserMultiFormatReader {
    possibleFormats: string[] = [];

    constructor() {
      zxing.readers.push(this);
    }

    decodeFromConstraints(
      constraints: unknown,
      video: unknown,
      callback: ScanCallback,
    ): Promise<IScannerControls> {
      return zxing.decodeFromConstraints(constraints, video, callback) as Promise<IScannerControls>;
    }
  }

  return {
    BrowserMultiFormatReader,
    BarcodeFormat: { EAN_13: "EAN_13" },
  };
});

type StopMock = Mock<() => void>;

function controls(): { stop: StopMock } {
  return { stop: vi.fn<() => void>() };
}

function result(text: string, format = "EAN_13") {
  return { getBarcodeFormat: () => format, getText: () => text };
}

function lastCallback(): ScanCallback {
  const call = zxing.decodeFromConstraints.mock.calls.at(-1);
  const callback = call?.[2] as ScanCallback | undefined;
  if (!callback) throw new Error("Callback de scan attendu.");
  return callback;
}

beforeEach(() => {
  zxing.decodeFromConstraints.mockReset();
  zxing.readers.length = 0;
});

describe("startIsbnScanner", () => {
  it("lit un EAN-13 valide, arrête la caméra et transmet l'ISBN", async () => {
    const sessionControls = controls();
    zxing.decodeFromConstraints.mockResolvedValue(sessionControls);
    const video = document.createElement("video");
    const onDetected = vi.fn();

    const session = await startIsbnScanner({ video, onDetected });

    expect(zxing.readers[0]?.possibleFormats).toEqual(["EAN_13"]);
    const constraints = zxing.decodeFromConstraints.mock.calls[0]?.[0] as MediaStreamConstraints;
    expect(constraints.video).toMatchObject({ facingMode: { ideal: "environment" } });
    expect(zxing.decodeFromConstraints.mock.calls[0]?.[1]).toBe(video);

    const callback = lastCallback();
    callback(result("9782070368228"), undefined, sessionControls);
    callback(result("9782070368228"), undefined, sessionControls);
    expect(onDetected).toHaveBeenCalledTimes(1);
    expect(onDetected).toHaveBeenCalledWith("9782070368228");
    expect(sessionControls.stop).toHaveBeenCalledTimes(1);

    session.stop();
    expect(sessionControls.stop).toHaveBeenCalledTimes(1);
  });

  it("ignore les codes absents, non EAN-13 ou avec une clé invalide", async () => {
    const sessionControls = controls();
    zxing.decodeFromConstraints.mockResolvedValue(sessionControls);
    const onDetected = vi.fn();
    await startIsbnScanner({ video: document.createElement("video"), onDetected });
    const callback = lastCallback();

    callback(undefined, new Error("pas de code"), sessionControls);
    callback(result("9782070368228", "QR_CODE"), undefined, sessionControls);
    callback(result("9782070368229"), undefined, sessionControls);
    callback(result("9772070368228"), undefined, sessionControls);

    expect(onDetected).not.toHaveBeenCalled();
    expect(sessionControls.stop).not.toHaveBeenCalled();
  });

  it("arrête la caméra à la demande et reste idempotent", async () => {
    const sessionControls = controls();
    zxing.decodeFromConstraints.mockResolvedValue(sessionControls);
    const session = await startIsbnScanner({
      video: document.createElement("video"),
      onDetected: vi.fn(),
    });

    session.stop();
    session.stop();
    expect(sessionControls.stop).toHaveBeenCalledTimes(1);
  });

  it("ne redémarre pas la boucle si la détection précède la résolution du démarrage", async () => {
    const sessionControls = controls();
    const onDetected = vi.fn();
    zxing.decodeFromConstraints.mockImplementation(
      (_constraints: unknown, _video: unknown, callback: ScanCallback) => {
        callback(result("9782070368228"), undefined, sessionControls);
        return Promise.resolve(sessionControls);
      },
    );

    const session = await startIsbnScanner({
      video: document.createElement("video"),
      onDetected,
    });

    expect(onDetected).toHaveBeenCalledWith("9782070368228");
    expect(sessionControls.stop).toHaveBeenCalledTimes(1);
    session.stop();
    expect(sessionControls.stop).toHaveBeenCalledTimes(1);
  });
});

describe("scannerErrorMessage", () => {
  it("traduit les refus et absences de caméra", () => {
    expect(scannerErrorMessage(new DOMException("refus", "NotAllowedError"))).toContain(
      "refusé",
    );
    expect(scannerErrorMessage({ name: "NotFoundError" })).toContain("Aucune caméra");
    expect(scannerErrorMessage({ name: "NotReadableError" })).toContain("déjà utilisée");
    expect(scannerErrorMessage({ name: "OverconstrainedError" })).toContain(
      "ne permet pas de démarrer",
    );
  });

  it("donne un message générique avec le repli HTTPS", () => {
    expect(scannerErrorMessage(new Error("inconnu"))).toContain("HTTPS");
    expect(scannerErrorMessage(null)).toContain("HTTPS");
    expect(scannerErrorMessage({ name: 42 })).toContain("HTTPS");
  });
});
