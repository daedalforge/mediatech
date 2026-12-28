import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("applique des valeurs par défaut sûres", () => {
    expect(loadConfig({})).toEqual({
      nodeEnv: "development",
      host: "0.0.0.0",
      port: 3000,
      databasePath: "data/mediatech.db",
      webDist: "dist/web",
      timezone: "Europe/Paris",
      auth: null,
      secureCookies: false,
    });
  });

  it("lit et convertit les variables fournies", () => {
    expect(
      loadConfig({
        NODE_ENV: "production",
        HOST: "127.0.0.1",
        PORT: "8080",
        DATABASE_PATH: "/data/mediatech.db",
        WEB_DIST: "/srv/web",
        APP_TIMEZONE: "America/New_York",
      }),
    ).toEqual({
      nodeEnv: "production",
      host: "127.0.0.1",
      port: 8080,
      databasePath: "/data/mediatech.db",
      webDist: "/srv/web",
      timezone: "America/New_York",
      auth: null,
      secureCookies: true,
    });
  });

  it("refuse un port invalide", () => {
    expect(() => loadConfig({ PORT: "0" })).toThrow(/Configuration invalide/);
    expect(() => loadConfig({ PORT: "abc" })).toThrow(/Configuration invalide/);
    expect(() => loadConfig({ PORT: "70000" })).toThrow(/Configuration invalide/);
  });

  it("refuse un environnement inconnu", () => {
    expect(() => loadConfig({ NODE_ENV: "staging" })).toThrow(/Configuration invalide/);
  });

  it("refuse un fuseau horaire inconnu", () => {
    expect(() => loadConfig({ APP_TIMEZONE: "Mars/Olympus" })).toThrow(/Configuration invalide/);
  });

  it("active l'authentification quand un mot de passe est fourni", () => {
    expect(loadConfig({ APP_USERNAME: "moi", APP_PASSWORD: "secret123" }).auth).toEqual({
      username: "moi",
      password: "secret123",
    });
    expect(loadConfig({ APP_USERNAME: "  moi  ", APP_PASSWORD: "secret123" }).auth?.username).toBe("moi");
    expect(loadConfig({ APP_PASSWORD: "secret123" }).auth?.username).toBe("mediatech");
    expect(() => loadConfig({ APP_PASSWORD: "court" })).toThrow(/Configuration invalide/);
  });

  it("lit la clé Google Books optionnelle", () => {
    expect(loadConfig({}).googleBooksApiKey).toBeUndefined();
    expect(loadConfig({ GOOGLE_BOOKS_API_KEY: "  cle-google  " }).googleBooksApiKey).toBe("cle-google");
    expect(() => loadConfig({ GOOGLE_BOOKS_API_KEY: "   " })).toThrow(/Configuration invalide/);
  });

  it("active le fournisseur IA optionnel quand la clé et le modèle sont fournis", () => {
    expect(loadConfig({}).assistant).toBeUndefined();
    expect(loadConfig({ ASSISTANT_API_KEY: "  cle  ", ASSISTANT_MODEL: "  modele  " }).assistant).toEqual({
      apiKey: "cle",
      model: "modele",
      apiBaseUrl: "https://api.openai.com/v1",
    });
    expect(
      loadConfig({
        ASSISTANT_API_KEY: "cle",
        ASSISTANT_MODEL: "modele",
        ASSISTANT_API_BASE_URL: "https://api.mistral.ai/v1",
      }).assistant?.apiBaseUrl,
    ).toBe("https://api.mistral.ai/v1");
  });

  it("refuse une configuration IA incomplète ou invalide", () => {
    expect(() => loadConfig({ ASSISTANT_API_KEY: "cle" })).toThrow(/ensemble/);
    expect(() => loadConfig({ ASSISTANT_MODEL: "modele" })).toThrow(/ensemble/);
    expect(() => loadConfig({ ASSISTANT_API_KEY: "   ", ASSISTANT_MODEL: "modele" })).toThrow(
      /Configuration invalide/,
    );
    expect(() => loadConfig({ ASSISTANT_API_KEY: "cle", ASSISTANT_MODEL: "modele", ASSISTANT_API_BASE_URL: "pas une url" })).toThrow(
      /Configuration invalide/,
    );
  });

  it("coupe toute l'IA du bibliothécaire quand ASSISTANT_AI_ENABLED vaut false", () => {
    const provider = {
      ASSISTANT_API_KEY: "cle",
      ASSISTANT_MODEL: "modele",
      ASSISTANT_API_BASE_URL: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
      ASSISTANT_TRANSCRIPTION_MODEL: "whisper-large-v3",
      ASSISTANT_VISION_MODEL: "qwen3-vl-30b-a3b",
    };
    expect(loadConfig({ ...provider, ASSISTANT_AI_ENABLED: "false" }).assistant).toBeUndefined();
    expect(loadConfig({ ...provider, ASSISTANT_AI_ENABLED: "true" }).assistant?.visionModel).toBe(
      "qwen3-vl-30b-a3b",
    );
    // Une configuration IA incomplète ne bloque pas le démarrage quand l'IA est coupée.
    expect(
      loadConfig({ ASSISTANT_AI_ENABLED: "false", ASSISTANT_API_KEY: "cle" }).assistant,
    ).toBeUndefined();
    expect(
      loadConfig({ ASSISTANT_AI_ENABLED: "false", ASSISTANT_VISION_MODEL: "qwen3-vl-30b-a3b" })
        .assistant,
    ).toBeUndefined();
    expect(() => loadConfig({ ASSISTANT_AI_ENABLED: "peut-être" })).toThrow(
      /Configuration invalide/,
    );
  });

  it("lit le modèle de transcription optionnel de la dictée", () => {
    expect(
      loadConfig({
        ASSISTANT_API_KEY: "cle",
        ASSISTANT_MODEL: "modele",
        ASSISTANT_TRANSCRIPTION_MODEL: "  whisper-large-v3  ",
      }).assistant?.transcriptionModel,
    ).toBe("whisper-large-v3");
    expect(
      loadConfig({
        ASSISTANT_API_KEY: "cle",
        ASSISTANT_MODEL: "modele",
        ASSISTANT_API_BASE_URL: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
      }).assistant?.transcriptionModel,
    ).toBeUndefined();
    expect(() =>
      loadConfig({ ASSISTANT_TRANSCRIPTION_MODEL: "whisper-large-v3" }),
    ).toThrow(/ASSISTANT_API_KEY/);
    expect(() =>
      loadConfig({
        ASSISTANT_API_KEY: "cle",
        ASSISTANT_MODEL: "modele",
        ASSISTANT_TRANSCRIPTION_MODEL: "   ",
      }),
    ).toThrow(/Configuration invalide/);
  });

  it("lit le modèle de vision optionnel de la photo de description", () => {
    expect(
      loadConfig({
        ASSISTANT_API_KEY: "cle",
        ASSISTANT_MODEL: "modele",
        ASSISTANT_VISION_MODEL: "  qwen3-vl-30b-a3b  ",
      }).assistant?.visionModel,
    ).toBe("qwen3-vl-30b-a3b");
    expect(
      loadConfig({
        ASSISTANT_API_KEY: "cle",
        ASSISTANT_MODEL: "modele",
      }).assistant?.visionModel,
    ).toBeUndefined();
    expect(() => loadConfig({ ASSISTANT_VISION_MODEL: "qwen3-vl-30b-a3b" })).toThrow(
      /ASSISTANT_API_KEY/,
    );
    expect(() =>
      loadConfig({
        ASSISTANT_API_KEY: "cle",
        ASSISTANT_MODEL: "modele",
        ASSISTANT_VISION_MODEL: "   ",
      }),
    ).toThrow(/Configuration invalide/);
  });

  it("active le cookie Secure en production, sauf demande explicite contraire", () => {
    expect(loadConfig({ NODE_ENV: "production" }).secureCookies).toBe(true);
    expect(loadConfig({ NODE_ENV: "production", SESSION_COOKIE_SECURE: "false" }).secureCookies).toBe(false);
    expect(loadConfig({ SESSION_COOKIE_SECURE: "true" }).secureCookies).toBe(true);
    expect(() => loadConfig({ SESSION_COOKIE_SECURE: "peut-être" })).toThrow(/Configuration invalide/);
  });
});
