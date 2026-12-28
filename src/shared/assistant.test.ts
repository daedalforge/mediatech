import { describe, expect, it } from "vitest";
import {
  ASSISTANT_IMAGE_MAX_BYTES,
  isAssistantImageContentType,
} from "./assistant.js";

describe("formats d'image de la photo de description", () => {
  it("accepte les formats image pris en charge", () => {
    expect(isAssistantImageContentType("image/jpeg")).toBe(true);
    expect(isAssistantImageContentType("image/png")).toBe(true);
    expect(isAssistantImageContentType("image/webp")).toBe(true);
    expect(isAssistantImageContentType("image/gif")).toBe(true);
  });

  it("refuse les autres formats et l'absence de type", () => {
    expect(isAssistantImageContentType(undefined)).toBe(false);
    expect(isAssistantImageContentType("image/svg+xml")).toBe(false);
    expect(isAssistantImageContentType("text/plain")).toBe(false);
  });

  it("limite l'image à 2 Mo", () => {
    expect(ASSISTANT_IMAGE_MAX_BYTES).toBe(2_000_000);
  });
});
