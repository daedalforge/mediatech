import { describe, expect, it, vi } from "vitest";
import {
  CoverImageError,
  fitCoverImage,
  initialCoverScale,
  prepareCoverImage,
  scaledDimensions,
} from "./cover-image.js";

function fileOfSize(name: string, size: number, type = "image/png"): File {
  return new File([new Uint8Array(size)], name, { type });
}

function blobOfSize(size: number, type: string): Blob {
  return new Blob([new Uint8Array(size)], { type });
}

describe("scaledDimensions", () => {
  it("conserve le rapport d'aspect et arrondit", () => {
    expect(scaledDimensions(1000, 1500, 0.5)).toEqual({ width: 500, height: 750 });
    expect(scaledDimensions(1001, 1501, 0.5)).toEqual({ width: 501, height: 751 });
  });

  it("borne l'échelle et les dimensions minimales", () => {
    expect(scaledDimensions(1000, 2000, 2)).toEqual({ width: 1000, height: 2000 });
    expect(scaledDimensions(1000, 2000, -1)).toEqual({ width: 1, height: 1 });
    expect(scaledDimensions(2, 3, 0)).toEqual({ width: 1, height: 1 });
  });
});

describe("initialCoverScale", () => {
  it("ne réduit pas une image déjà assez petite", () => {
    expect(initialCoverScale(1_000, 2_000)).toBe(1);
    expect(initialCoverScale(0, 2_000)).toBe(1);
    expect(initialCoverScale(1_000, 0)).toBe(1);
  });

  it("réduit proportionnellement puis borne l'échelle", () => {
    expect(initialCoverScale(5_000, 2_000)).toBeCloseTo(Math.sqrt(0.4) * 0.9);
    expect(initialCoverScale(1_000_000_000, 2_000)).toBe(0.1);
  });
});

describe("fitCoverImage", () => {
  it("choisit la première qualité qui tient sous la limite", async () => {
    const encode = vi.fn(async (_width: number, _height: number, quality: number) =>
      blobOfSize(quality <= 0.72 ? 400 : 900, "image/jpeg"),
    );
    const result = await fitCoverImage({
      width: 1000,
      height: 1500,
      byteSize: 5_000,
      maxBytes: 800,
      encode,
    });
    expect(result.blob.size).toBeLessThanOrEqual(800);
    expect(result.width).toBeLessThanOrEqual(1000);
    expect(result.height).toBeLessThanOrEqual(1500);
    expect(encode).toHaveBeenCalledTimes(2);
  });

  it("réduit les dimensions quand toutes les qualités sont trop lourdes", async () => {
    const sizes: string[] = [];
    const encode = vi.fn(async (width: number, height: number) => {
      sizes.push(`${width}x${height}`);
      return blobOfSize(width * height > 100_000 ? 10_000 : 100, "image/jpeg");
    });
    const result = await fitCoverImage({
      width: 1000,
      height: 1000,
      byteSize: 5_000,
      maxBytes: 1000,
      encode,
    });
    expect(result.blob.size).toBeLessThanOrEqual(1000);
    expect(result.width).toBeLessThan(1000);
    expect(new Set(sizes).size).toBeGreaterThan(1);
  });

  it("échoue quand l'image ne peut plus être réduite", async () => {
    const encode = vi.fn(async () => blobOfSize(5_000, "image/jpeg"));
    await expect(
      fitCoverImage({
        width: 2,
        height: 2,
        byteSize: 5_000,
        maxBytes: 1_000,
        encode,
      }),
    ).rejects.toMatchObject({ code: "too-large" });
  });
});

describe("prepareCoverImage", () => {
  it("refuse un format non pris en charge", async () => {
    await expect(
      prepareCoverImage(fileOfSize("x.svg", 10, "image/svg+xml")),
    ).rejects.toMatchObject({ code: "invalid-type" });
  });

  it("laisse passer une image sous la limite sans redimensionner", async () => {
    const resize = vi.fn(async () => fileOfSize("x.jpg", 10, "image/jpeg"));
    const file = fileOfSize("x.png", 1_000);
    const result = await prepareCoverImage(file, { maxBytes: 2_000, resize });
    expect(result).toBe(file);
    expect(resize).not.toHaveBeenCalled();
  });

  it("redimensionne une image trop lourde", async () => {
    const resized = fileOfSize("x.jpg", 1_000, "image/jpeg");
    const resize = vi.fn(async () => resized);
    const result = await prepareCoverImage(fileOfSize("x.png", 5_000), {
      maxBytes: 2_000,
      resize,
    });
    expect(result).toBe(resized);
    expect(resize).toHaveBeenCalledTimes(1);
  });

  it("échoue si le redimensionnement ne passe pas sous la limite", async () => {
    const resize = vi.fn(async () => fileOfSize("x.jpg", 3_000, "image/jpeg"));
    await expect(
      prepareCoverImage(fileOfSize("x.png", 5_000), { maxBytes: 2_000, resize }),
    ).rejects.toBeInstanceOf(CoverImageError);
  });

  it("accepte un fichier sans type MIME déclaré", async () => {
    const resize = vi.fn(async () => fileOfSize("x.jpg", 100, "image/jpeg"));
    const result = await prepareCoverImage(fileOfSize("x", 5_000, ""), {
      maxBytes: 2_000,
      resize,
    });
    expect(result.size).toBe(100);
  });
});
