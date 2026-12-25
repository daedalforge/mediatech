import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { validationErrorMessage } from "../validation.js";
import type { MetadataProvider } from "./provider.js";

const metadataQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, "Indiquez un titre, un auteur ou un ISBN.")
    .max(200, "La recherche est trop longue."),
});

export interface MetadataRoutesOptions {
  readonly metadata: MetadataProvider;
}

export function registerMetadataRoutes(app: FastifyInstance, options: MetadataRoutesOptions): void {
  app.get("/api/metadata/search", async (request, reply) => {
    const parsed = metadataQuerySchema.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    try {
      return await options.metadata.search(parsed.data.q);
    } catch (error) {
      request.log.error(error);
      return reply.code(502).send({ error: "Le service de métadonnées est indisponible." });
    }
  });
}
