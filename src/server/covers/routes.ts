import type { FastifyInstance } from "fastify";
import {
  ALLOWED_COVER_CONTENT_TYPES,
  MAX_COVER_BYTES,
  coverUrlForIsbn,
  coverUrlForUpload,
} from "../../shared/covers.js";
import { currentAccount } from "../accounts/guard.js";
import type { LibrariesStore } from "../libraries/repository.js";
import { validationErrorMessage } from "../validation.js";
import { CoverServiceError, type CoverService } from "./service.js";
import { CoverUploadError, type CoverUploadService } from "./upload.js";
import {
  coverIsbnParamsSchema,
  coverUploadParamsSchema,
  libraryCoverParamsSchema,
} from "./schema.js";

export interface CoverRoutesOptions {
  readonly covers: CoverService;
  readonly uploads: CoverUploadService;
  readonly libraries: LibrariesStore;
}

function coverUnavailable(): { error: string } {
  return { error: "Le service de couvertures est indisponible." };
}

export function registerCoverRoutes(app: FastifyInstance, options: CoverRoutesOptions): void {
  app.addContentTypeParser(
    [...ALLOWED_COVER_CONTENT_TYPES, "application/octet-stream"],
    { parseAs: "buffer", bodyLimit: MAX_COVER_BYTES },
    (_request, body, done) => {
      done(null, body);
    },
  );

  app.get("/api/covers/isbn/:isbn", async (request, reply) => {
    const params = coverIsbnParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const coverUrl = coverUrlForIsbn(params.data.isbn);
    if (!coverUrl) return reply.code(400).send({ error: "ISBN invalide." });
    const isbn = coverUrl.slice(coverUrl.lastIndexOf("/") + 1);
    try {
      const image = await options.covers.resolve(isbn);
      if (!image) {
        return reply.code(404).send({ error: "Aucune couverture trouvée pour cet ISBN." });
      }
      return reply
        .header("content-type", image.contentType)
        .header("x-content-type-options", "nosniff")
        .header("cache-control", "private, max-age=86400")
        .send(image.data);
    } catch (error) {
      request.log.error(error);
      if (error instanceof CoverServiceError) return reply.code(502).send(coverUnavailable());
      throw error;
    }
  });

  app.post("/api/covers/isbn/:isbn/resolve", async (request, reply) => {
    const params = coverIsbnParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const coverUrl = coverUrlForIsbn(params.data.isbn);
    if (!coverUrl) return reply.code(400).send({ error: "ISBN invalide." });
    const isbn = coverUrl.slice(coverUrl.lastIndexOf("/") + 1);
    try {
      const image = await options.covers.resolve(isbn);
      if (!image) {
        return reply.code(404).send({ error: "Aucune couverture trouvée pour cet ISBN." });
      }
      return { cover: coverUrl };
    } catch (error) {
      request.log.error(error);
      if (error instanceof CoverServiceError) return reply.code(502).send(coverUnavailable());
      throw error;
    }
  });

  app.get("/api/covers/isbn/:isbn/meta", async (request, reply) => {
    const params = coverIsbnParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const coverUrl = coverUrlForIsbn(params.data.isbn);
    if (!coverUrl) return reply.code(400).send({ error: "ISBN invalide." });
    const isbn = coverUrl.slice(coverUrl.lastIndexOf("/") + 1);
    const metadata = options.covers.metadata(isbn);
    if (!metadata) {
      return reply.code(404).send({ error: "Aucune couverture trouvée pour cet ISBN." });
    }
    return metadata;
  });

  app.post("/api/libraries/:libraryId/covers", async (request, reply) => {
    const params = libraryCoverParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    if (!options.libraries.findByIdForUser(params.data.libraryId, currentAccount(request).id)) {
      return reply.code(404).send({ error: `Bibliothèque introuvable : ${params.data.libraryId}.` });
    }
    const body: unknown = request.body;
    if (!Buffer.isBuffer(body)) {
      return reply.code(400).send({ error: "Image de couverture manquante." });
    }
    try {
      const record = options.uploads.store(params.data.libraryId, body);
      return reply.code(201).send({ cover: coverUrlForUpload(record.id) });
    } catch (error) {
      if (error instanceof CoverUploadError) return reply.code(400).send({ error: error.message });
      throw error;
    }
  });

  app.get("/api/covers/uploads/:id", async (request, reply) => {
    const params = coverUploadParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const upload = options.uploads.find(params.data.id);
    if (!upload) return reply.code(404).send({ error: "Couverture introuvable." });
    const library = options.libraries.findByIdForUser(upload.libraryId, currentAccount(request).id);
    if (!library) return reply.code(404).send({ error: "Couverture introuvable." });
    return reply
      .header("content-type", upload.contentType)
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "private, max-age=86400")
      .send(upload.data);
  });
}
