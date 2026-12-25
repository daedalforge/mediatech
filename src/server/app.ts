import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

export interface BuildAppOptions {
  readonly webDist?: string;
  readonly logger?: boolean;
}

/** Construit l'application HTTP sans l'écouter (utilisable dans les tests). */
export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });

  app.get("/api/health", async () => ({ status: "ok" }));

  if (options.webDist) {
    const root = resolve(options.webDist);
    if (existsSync(root)) {
      void app.register(fastifyStatic, { root });
    }
  }

  return app;
}
