// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { resizeCoverImage, resizeImageToJpeg } from "./cover-image.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubBitmap(width: number, height: number) {
  const close = vi.fn();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width, height, close }) as unknown as ImageBitmap),
  );
  return { close };
}

function stubCanvas(sizeFor: (width: number, height: number) => number | null): void {
  const original = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation(
    ((tagName: string, options?: ElementCreationOptions) => {
      if (tagName !== "canvas") return original(tagName, options);
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => ({
          fillStyle: "",
          fillRect: vi.fn(),
          drawImage: vi.fn(),
        }),
        toBlob: (callback: BlobCallback, type?: string) => {
          const size = sizeFor(canvas.width, canvas.height);
          if (size === null) {
            callback(null);
            return;
          }
          callback(
            new Blob([new Uint8Array(size)], {
              type: type ?? "image/jpeg",
            }),
          );
        },
      };
      return canvas as unknown as HTMLElement;
    }) as typeof document.createElement,
  );
}

function imageFile(size: number): File {
  return new File([new Uint8Array(size)], "grande.png", { type: "image/png" });
}

describe("resizeCoverImage", () => {
  it("recompresse et renomme l'image en JPEG sous la limite", async () => {
    const bitmap = stubBitmap(100, 200);
    stubCanvas(() => 1_000);
    const result = await resizeCoverImage(imageFile(5_000), 2_000);
    expect(result.name).toBe("grande.jpg");
    expect(result.type).toBe("image/jpeg");
    expect(result.size).toBe(1_000);
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it("réduit les dimensions jusqu'à passer sous la limite", async () => {
    stubBitmap(200, 400);
    const widths: number[] = [];
    stubCanvas((width) => {
      widths.push(width);
      return width * width * 4;
    });
    const result = await resizeCoverImage(imageFile(50_000), 2_000);
    expect(result.size).toBeLessThanOrEqual(2_000);
    expect(new Set(widths).size).toBeGreaterThan(1);
  });

  it("signale une image impossible à décoder", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new Error("illisible"))));
    await expect(resizeCoverImage(imageFile(5_000), 2_000)).rejects.toMatchObject({
      code: "decode-failed",
    });
  });

  it("signale une image impossible à réduire sous la limite", async () => {
    stubBitmap(4, 4);
    stubCanvas(() => 50_000);
    await expect(resizeCoverImage(imageFile(50_000), 2_000)).rejects.toMatchObject({
      code: "too-large",
    });
  });

  it("signale un encodage impossible", async () => {
    stubBitmap(100, 200);
    stubCanvas(() => null);
    await expect(resizeCoverImage(imageFile(5_000), 2_000)).rejects.toMatchObject({
      code: "resize-failed",
    });
  });

  it("décode avec l'élément Image quand createImageBitmap est absent", async () => {
    vi.stubGlobal("createImageBitmap", undefined);
    const createObjectURL = vi.fn(() => "blob:test");
    const revokeObjectURL = vi.fn();
    const FakeURL = class extends URL {
      static override createObjectURL = createObjectURL;
      static override revokeObjectURL = revokeObjectURL;
    };
    vi.stubGlobal("URL", FakeURL);
    class FakeImage {
      naturalWidth = 100;
      naturalHeight = 200;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);
    stubCanvas(() => 1_000);

    const result = await resizeCoverImage(imageFile(5_000), 2_000);
    expect(result.size).toBe(1_000);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
  });
});

describe("resizeImageToJpeg", () => {
  it("borne la longueur maximale avant d'encoder", async () => {
    stubBitmap(4_000, 3_000);
    const sizes: string[] = [];
    stubCanvas((width, height) => {
      sizes.push(`${width}x${height}`);
      return 1_000;
    });

    const result = await resizeImageToJpeg(imageFile(5_000), { maxEdge: 1_600 });

    expect(sizes[0]).toBe("1600x1200");
    expect(result.name).toBe("grande.jpg");
    expect(result.type).toBe("image/jpeg");
  });
});
