import { describe, expect, it } from "vitest";
import {
  ALLOWED_COVER_CONTENT_TYPES,
  compactIsbn,
  coverUploadIdFromUrl,
  coverUrlForIsbn,
  coverUrlForUpload,
  detectCoverContentType,
  isAllowedCoverContentType,
  isAllowedCoverReference,
  isLocalCoverUrl,
  MAX_COVER_BYTES,
} from "./covers.js";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const GIF87_SIGNATURE = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61];
const GIF89_SIGNATURE = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const WEBP_SIGNATURE = [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];

describe("shared/covers", () => {
  it("normalise les ISBN et construit les URLs locales autorisées", () => {
    expect(compactIsbn("978-2-07-036822-8")).toBe("9782070368228");
    expect(compactIsbn("2 07 036822 x")).toBe("207036822X");
    expect(compactIsbn("pas-un-isbn")).toBeNull();
    expect(coverUrlForIsbn("9782070368228")).toBe("/api/covers/isbn/9782070368228");
    expect(coverUrlForIsbn("978207036822X")).toBeNull();
    expect(coverUrlForUpload("upload-1")).toBe("/api/covers/uploads/upload-1");
    expect(coverUploadIdFromUrl("/api/covers/uploads/upload-1")).toBe("upload-1");
    expect(coverUploadIdFromUrl("/api/covers/uploads/")).toBeNull();
    expect(coverUploadIdFromUrl("/api/covers/uploads/bad id")).toBeNull();
    expect(coverUploadIdFromUrl("/api/covers/isbn/9782070368228")).toBeNull();
    expect(isLocalCoverUrl("/api/covers/uploads/upload-1")).toBe(true);
    expect(isLocalCoverUrl("/api/covers/isbn/9782070368228")).toBe(true);
    expect(isLocalCoverUrl("/api/covers/isbn/pas-un-isbn")).toBe(false);
    expect(isLocalCoverUrl("https://exemple.test/cover.jpg")).toBe(false);
    expect(isAllowedCoverReference("/api/covers/uploads/upload-1")).toBe(true);
    expect(isAllowedCoverReference("https://exemple.test/cover.jpg")).toBe(true);
    expect(isAllowedCoverReference("http://exemple.test/cover.jpg")).toBe(true);
    expect(isAllowedCoverReference("javascript:alert(1)")).toBe(false);
    expect(isAllowedCoverReference("pas une url")).toBe(false);
  });

  it("détecte les formats d'image par signature binaire", () => {
    expect(detectCoverContentType(new Uint8Array(PNG_SIGNATURE))).toBe("image/png");
    expect(detectCoverContentType(new Uint8Array(JPEG_SIGNATURE))).toBe("image/jpeg");
    expect(detectCoverContentType(new Uint8Array(GIF87_SIGNATURE))).toBe("image/gif");
    expect(detectCoverContentType(new Uint8Array(GIF89_SIGNATURE))).toBe("image/gif");
    expect(detectCoverContentType(new Uint8Array(WEBP_SIGNATURE))).toBe("image/webp");
    expect(detectCoverContentType(new Uint8Array([]))).toBeNull();
    expect(detectCoverContentType(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(detectCoverContentType(new Uint8Array([0x89, 0x50, 0x4e]))).toBeNull();
    expect(detectCoverContentType(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x36, 0x61]))).toBeNull();
    expect(
      detectCoverContentType(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]),
      ),
    ).toBeNull();
  });

  it("expose les types acceptés et la taille maximale", () => {
    for (const type of ALLOWED_COVER_CONTENT_TYPES) {
      expect(isAllowedCoverContentType(type)).toBe(true);
    }
    expect(isAllowedCoverContentType("image/svg+xml")).toBe(false);
    expect(MAX_COVER_BYTES).toBe(2_000_000);
  });
});
