// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IScannerControls } from "@zxing/browser";
import type { Mock } from "vitest";
import {
  isIosDevice,
  scanIsbnFromImage,
  scannerErrorMessage,
  startIsbnScanner,
} from "./isbn-scan.js";

type ScanCallback = (
  result: { getBarcodeFormat: () => string; getText: () => string } | undefined,
  error: unknown,
  controls: IScannerControls,
) => void;

const zxing = vi.hoisted(() => ({
  decodeFromConstraints: vi.fn(),
  decodeFromImageUrl: vi.fn(),
  readers: [] as Array<{ possibleFormats: string[]; hints: Map<number, unknown> | undefined }>,
}));

vi.mock("@zxing/browser", () => {
  class BrowserMultiFormatReader {
    possibleFormats: string[] = [];
    readonly hints: Map<number, unknown> | undefined;

    constructor(hints?: Map<number, unknown>) {
      this.hints = hints;
      zxing.readers.push(this);
    }

    decodeFromConstraints(
      constraints: unknown,
      video: unknown,
      callback: ScanCallback,
    ): Promise<IScannerControls> {
      return zxing.decodeFromConstraints(constraints, video, callback) as Promise<IScannerControls>;
    }

    decodeFromImageUrl(url: string): Promise<unknown> {
      return zxing.decodeFromImageUrl(url);
    }
  }

  class HTMLCanvasElementLuminanceSource {
    width = 640;
    height = 480;
    tempCanvasElement: unknown = undefined;

    rotate(_angle: number): this {
      if (this.tempCanvasElement !== null) {
        throw new Error("Could not create a Canvas element.");
      }
      return this;
    }
  }

  return {
    BrowserMultiFormatReader,
    BarcodeFormat: { EAN_13: "EAN_13" },
    HTMLCanvasElementLuminanceSource,
  };
});

vi.mock("@zxing/library", () => ({
  DecodeHintType: { TRY_HARDER: 3 },
}));

type StopMock = Mock<() => void>;

interface RotatableSourceForTest {
  width: number;
  height: number;
  rotate(angle: number): unknown;
}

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
  zxing.decodeFromImageUrl.mockReset();
  zxing.readers.length = 0;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:test"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
});

describe("startIsbnScanner", () => {
  it("lit un EAN-13 valide, arrête la caméra et transmet l'ISBN", async () => {
    const sessionControls = controls();
    zxing.decodeFromConstraints.mockResolvedValue(sessionControls);
    const video = document.createElement("video");
    const onDetected = vi.fn();

    const session = await startIsbnScanner({ video, onDetected });

    expect(zxing.readers[0]?.possibleFormats).toEqual(["EAN_13"]);
    expect(zxing.readers[0]?.hints?.get(3)).toBe(true);
    const constraints = zxing.decodeFromConstraints.mock.calls[0]?.[0] as MediaStreamConstraints;
    expect(constraints.video).toMatchObject({
      facingMode: { ideal: "environment" },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    });
    expect(zxing.decodeFromConstraints.mock.calls[0]?.[1]).toBe(video);

    const callback = lastCallback();
    callback(result("9782070368228"), undefined, sessionControls);
    callback(result("9782070368228"), undefined, sessionControls);
    expect(onDetected).toHaveBeenCalledTimes(1);
    expect(onDetected).toHaveBeenCalledWith("9782070368228");
    expect(sessionControls.stop).toHaveBeenCalledTimes(1);

    const { HTMLCanvasElementLuminanceSource } = await import("@zxing/browser");
    const LuminanceSourceForTest = HTMLCanvasElementLuminanceSource as unknown as new () => RotatableSourceForTest;
    const vertical = new LuminanceSourceForTest();
    vertical.rotate(90);
    expect([vertical.width, vertical.height]).toEqual([480, 640]);
    vertical.rotate(45);
    expect([vertical.width, vertical.height]).toEqual([480, 640]);
    const diagonal = new LuminanceSourceForTest();
    diagonal.rotate(45);
    expect([diagonal.width, diagonal.height]).toEqual([640, 480]);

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

describe("isIosDevice", () => {
  it("détecte les iPhone, iPad et iPod, y compris iPadOS tactile", () => {
    expect(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
  });

  it("laisse les autres appareils utiliser la caméra en flux continu", () => {
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isIosDevice("Mozilla/5.0 (Linux; Android 15; Pixel 9)", 5)).toBe(false);
    expect(isIosDevice("Mozilla/5.0 (X11; Linux x86_64)", 0)).toBe(false);
    expect(isIosDevice("", 0)).toBe(false);
  });
});

describe("scanIsbnFromImage", () => {
  it("lit un EAN-13 sur une photo et libère l’URL temporaire", async () => {
    zxing.decodeFromImageUrl.mockResolvedValue(result("9782070368228"));
    const file = new File([new Uint8Array([0xff, 0xd8])], "livre.jpg", { type: "image/jpeg" });

    await expect(scanIsbnFromImage(file)).resolves.toBe("9782070368228");
    expect(zxing.decodeFromImageUrl).toHaveBeenCalledWith("blob:test");
    expect(zxing.readers[0]?.possibleFormats).toEqual(["EAN_13"]);
    expect(zxing.readers[0]?.hints?.get(3)).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });

  it("ignore un code qui n’est pas un EAN-13 valide", async () => {
    zxing.decodeFromImageUrl.mockResolvedValueOnce(result("9782070368228", "QR_CODE"));
    await expect(scanIsbnFromImage(new Blob(["x"], { type: "image/png" }))).resolves.toBeNull();
    zxing.decodeFromImageUrl.mockResolvedValueOnce(result("9772070368228"));
    await expect(scanIsbnFromImage(new Blob(["x"], { type: "image/png" }))).resolves.toBeNull();
  });

  it("considère l’absence de code comme un résultat vide et propage les autres erreurs", async () => {
    const notFound = new Error("absent");
    notFound.name = "NotFoundException";
    zxing.decodeFromImageUrl.mockRejectedValueOnce(notFound);
    await expect(scanIsbnFromImage(new Blob(["x"], { type: "image/png" }))).resolves.toBeNull();

    zxing.decodeFromImageUrl.mockRejectedValueOnce(new Error("lecture impossible"));
    await expect(scanIsbnFromImage(new Blob(["x"], { type: "image/png" }))).rejects.toThrow(
      "lecture impossible",
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });

  it("refuse un fichier qui n’est pas une image", async () => {
    await expect(
      scanIsbnFromImage(new Blob(["texte"], { type: "text/plain" })),
    ).rejects.toThrow("pas une image");
    expect(zxing.decodeFromImageUrl).not.toHaveBeenCalled();
  });
});
