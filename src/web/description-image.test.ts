import { describe, expect, it, vi } from "vitest";
import { CoverImageError } from "./cover-image.js";
import { prepareDescriptionImage } from "./description-image.js";

function fileOfSize(name: string, size: number, type = "image/png"): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe("prepareDescriptionImage", () => {
  it("refuse un format d'image non pris en charge", async () => {
    await expect(
      prepareDescriptionImage(fileOfSize("x.heic", 10, "image/heic")),
    ).rejects.toMatchObject({ code: "invalid-type" });
  });

  it("délègue la préparation au redimensionnement", async () => {
    const prepared = fileOfSize("photo.jpg", 1_000, "image/jpeg");
    const resize = vi.fn(async () => prepared);
    const file = fileOfSize("photo.png", 5_000);

    const result = await prepareDescriptionImage(file, { resize });

    expect(result).toBe(prepared);
    expect(resize).toHaveBeenCalledWith(file);
  });

  it("accepte un fichier sans type MIME déclaré", async () => {
    const prepared = fileOfSize("photo.jpg", 1_000, "image/jpeg");
    const result = await prepareDescriptionImage(fileOfSize("photo", 5_000, ""), {
      resize: async () => prepared,
    });
    expect(result).toBe(prepared);
  });

  it("échoue si l'image préparée dépasse encore la limite", async () => {
    await expect(
      prepareDescriptionImage(fileOfSize("photo.png", 5_000), {
        maxBytes: 2_000,
        resize: async () => fileOfSize("photo.jpg", 3_000, "image/jpeg"),
      }),
    ).rejects.toBeInstanceOf(CoverImageError);
  });

});
