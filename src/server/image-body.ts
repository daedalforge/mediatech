import type { FastifyInstance } from "fastify";
import { ALLOWED_COVER_CONTENT_TYPES, MAX_COVER_BYTES } from "../shared/covers.js";

/**
 * Enregistre une seule fois le parseur binaire des images (couvertures, photo de description).
 * Le parseur est partagé pour éviter un doublon quand plusieurs groupes de routes acceptent
 * des images.
 */
export function registerImageBodyParser(app: FastifyInstance): void {
  if (app.hasContentTypeParser("image/jpeg")) return;
  app.addContentTypeParser(
    [...ALLOWED_COVER_CONTENT_TYPES, "application/octet-stream"],
    { parseAs: "buffer", bodyLimit: MAX_COVER_BYTES },
    (_request, body, done) => {
      done(null, body);
    },
  );
}
