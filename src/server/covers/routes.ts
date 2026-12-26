import type { FastifyInstance } from "fastify";
import { coverUrlForIsbn } from "../../shared/covers.js";
import { validationErrorMessage } from "../validation.js";
import { CoverServiceError, type CoverService } from "./service.js";
import { coverIsbnParamsSchema } from "./schema.js";

export interface CoverRoutesOptions {
  readonly covers: CoverService;
}

function coverUnavailable(): { error: string } {
  return { error: "Le service de couvertures est indisponible." };
}

export function registerCoverRoutes(app: FastifyInstance, options: CoverRoutesOptions): void {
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
}
