import { randomUUID } from "node:crypto";
import { buildApp } from "./app.js";
import { SqliteBooksRepository } from "./books/repository.js";
import { todayISOInTimeZone } from "./clock.js";
import { loadConfig, type AppConfig } from "./config.js";
import { openDatabase, type SqliteDatabase } from "./db/database.js";
import { migrate } from "./db/migrations.js";
import { createBnFMetadataProvider } from "./metadata/bnf.js";
import { createIsbnFallbackMetadataProvider } from "./metadata/fallback.js";
import { createOpenLibraryMetadataProvider } from "./metadata/provider.js";

async function main(): Promise<void> {
  let config: AppConfig;
  try {
    config = loadConfig();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Configuration invalide");
    process.exitCode = 1;
    return;
  }

  let db: SqliteDatabase;
  try {
    db = openDatabase(config.databasePath);
    migrate(db);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Impossible d'initialiser la base de données.");
    process.exitCode = 1;
    return;
  }

  const app = buildApp({
    books: new SqliteBooksRepository(db),
    metadata: createIsbnFallbackMetadataProvider({
      primary: createOpenLibraryMetadataProvider(),
      fallback: createBnFMetadataProvider(),
    }),
    today: () => todayISOInTimeZone(config.timezone),
    newId: randomUUID,
    webDist: config.webDist,
    auth: config.auth,
    logger: true,
  });
  app.addHook("onClose", async () => {
    db.close();
  });

  const shutdown = (): void => {
    void app.close().catch((error: unknown) => {
      app.log.error(error);
      process.exitCode = 1;
    });
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (error) {
    app.log.error(error);
    process.exitCode = 1;
    await app.close();
  }
}

void main();
