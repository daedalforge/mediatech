import { randomUUID } from "node:crypto";
import { buildApp } from "./app.js";
import { SqliteAuthRepository } from "./accounts/repository.js";
import { AccountsService } from "./accounts/service.js";
import { createOpenAiCompatibleAssistantGenerator } from "./assistant/provider.js";
import { createOpenAiCompatibleTranscriber } from "./assistant/transcription.js";
import { createOpenAiCompatibleVisionReader } from "./assistant/vision.js";
import { enrichExistingBooks } from "./books/enrichment.js";
import { SqliteBooksRepository } from "./books/repository.js";
import { todayISOInTimeZone } from "./clock.js";
import { loadConfig, type AppConfig } from "./config.js";
import { openDatabase, type SqliteDatabase } from "./db/database.js";
import { migrate } from "./db/migrations.js";
import { createBnFMetadataProvider } from "./metadata/bnf.js";
import { createMetadataProviderChain } from "./metadata/compose.js";
import { createGoogleBooksMetadataProvider } from "./metadata/google.js";
import { SqliteLibrariesRepository } from "./libraries/repository.js";
import { SqliteLocationsRepository } from "./locations/repository.js";
import { SqliteLoansRepository } from "./loans/repository.js";
import {
  SqliteCoverCacheRepository,
  SqliteCoverUploadRepository,
} from "./covers/repository.js";
import { CoverService } from "./covers/service.js";
import { CoverUploadService } from "./covers/upload.js";
import { createOpenLibraryMetadataProvider } from "./metadata/provider.js";
import { SqliteThemesRepository } from "./themes/repository.js";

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

  const now = (): Date => new Date();
  const uploads = new CoverUploadService(new SqliteCoverUploadRepository(db), {
    now,
    newId: randomUUID,
  });
  const accounts = new AccountsService(new SqliteAuthRepository(db), {
    now,
    newId: randomUUID,
  });
  const themes = new SqliteThemesRepository(db, now);
  const books = new SqliteBooksRepository(db);
  const covers = new CoverService(new SqliteCoverCacheRepository(db), {
    now,
    ...(config.googleBooksApiKey ? { googleBooksApiKey: config.googleBooksApiKey } : {}),
  });
  const openLibrary = createOpenLibraryMetadataProvider({ siblingDescriptions: false });
  const openLibraryRelated = createOpenLibraryMetadataProvider();
  const googleBooks = createGoogleBooksMetadataProvider({
    ...(config.googleBooksApiKey ? { apiKey: config.googleBooksApiKey } : {}),
  });
  const metadata = createMetadataProviderChain({
    bnf: createBnFMetadataProvider(),
    openLibrary,
    openLibraryRelated,
    googleBooks,
  });
  const assistantGenerator = config.assistant
    ? createOpenAiCompatibleAssistantGenerator({
        apiKey: config.assistant.apiKey,
        model: config.assistant.model,
        baseUrl: config.assistant.apiBaseUrl,
      })
    : null;
  const assistantTranscription =
    config.assistant?.transcriptionModel === undefined
      ? null
      : createOpenAiCompatibleTranscriber({
          apiKey: config.assistant.apiKey,
          model: config.assistant.transcriptionModel,
          baseUrl: config.assistant.apiBaseUrl,
        });
  const assistantVision =
    config.assistant?.visionModel === undefined
      ? null
      : createOpenAiCompatibleVisionReader({
          apiKey: config.assistant.apiKey,
          model: config.assistant.visionModel,
          baseUrl: config.assistant.apiBaseUrl,
        });
  const app = buildApp({
    books,
    libraries: new SqliteLibrariesRepository(db),
    locations: new SqliteLocationsRepository(db),
    loans: new SqliteLoansRepository(db),
    covers,
    uploads,
    accounts,
    themes,
    metadata,
    today: () => todayISOInTimeZone(config.timezone),
    now,
    newId: randomUUID,
    webDist: config.webDist,
    secureCookies: config.secureCookies,
    auth: config.auth,
    assistantGenerator,
    assistantTranscription,
    assistantVision,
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
    // Reprise unique des livres antérieurs à la migration v9 : rien à faire si tout est complet.
    void enrichExistingBooks({ books, metadata, covers, now })
      .then((summary) => app.log.info({ enrichment: summary }, "Reprise des livres existants terminée."))
      .catch((error: unknown) => app.log.error(error, "Reprise des livres existants impossible."));
  } catch (error) {
    app.log.error(error);
    process.exitCode = 1;
    await app.close();
  }
}

void main();
