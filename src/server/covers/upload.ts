import { detectCoverContentType, MAX_COVER_BYTES } from "../../shared/covers.js";
import type { CoverUploadRecord, CoverUploadStore } from "./repository.js";

export interface CoverUploadServiceOptions {
  readonly now?: () => Date;
  readonly newId: () => string;
  readonly maxBytes?: number;
}

export type CoverUploadErrorCode = "empty" | "invalid-type" | "too-large";

export class CoverUploadError extends Error {
  readonly code: CoverUploadErrorCode;

  constructor(code: CoverUploadErrorCode, message: string) {
    super(message);
    this.name = "CoverUploadError";
    this.code = code;
  }
}

/** Valide, stocke et retrouve les couvertures téléversées par les membres. */
export class CoverUploadService {
  private readonly repository: CoverUploadStore;
  private readonly now: () => Date;
  private readonly newId: () => string;
  private readonly maxBytes: number;

  constructor(repository: CoverUploadStore, options: CoverUploadServiceOptions) {
    this.repository = repository;
    this.now = options.now ?? (() => new Date());
    this.newId = options.newId;
    this.maxBytes = options.maxBytes ?? MAX_COVER_BYTES;
  }

  store(libraryId: string, data: Buffer): CoverUploadRecord {
    if (data.byteLength === 0) {
      throw new CoverUploadError("empty", "L'image est vide.");
    }
    if (data.byteLength > this.maxBytes) {
      throw new CoverUploadError("too-large", "L'image est trop volumineuse.");
    }
    const contentType = detectCoverContentType(data);
    if (contentType === null) {
      throw new CoverUploadError(
        "invalid-type",
        "Format d'image non pris en charge. Utilisez JPEG, PNG, WebP ou GIF.",
      );
    }
    const record: CoverUploadRecord = {
      id: this.newId(),
      libraryId,
      contentType,
      data,
      createdAt: this.now().toISOString(),
    };
    this.repository.save(record);
    return record;
  }

  find(id: string): CoverUploadRecord | null {
    return this.repository.find(id);
  }
}
