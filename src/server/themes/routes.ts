import type { FastifyInstance } from "fastify";
import { currentAccount } from "../accounts/guard.js";
import { validationErrorMessage } from "../validation.js";
import type { ThemesStore } from "./repository.js";
import { themePreferencesSchema } from "./schema.js";

export interface ThemeRoutesOptions {
  readonly themes: ThemesStore;
}

export function registerThemeRoutes(
  app: FastifyInstance,
  options: ThemeRoutesOptions,
): void {
  app.get("/api/preferences/theme", async (request) =>
    options.themes.get(currentAccount(request).id),
  );

  app.put("/api/preferences/theme", async (request, reply) => {
    const parsed = themePreferencesSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    }
    const account = currentAccount(request);
    options.themes.save(account.id, parsed.data);
    return reply.code(200).send(parsed.data);
  });
}
