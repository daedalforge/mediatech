import { z } from "zod";
import type { AuthConfig } from "./auth.js";

export type NodeEnv = "development" | "test" | "production";

function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("fr-FR", { timeZone });
    return true;
  } catch {
    return false;
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_PATH: z.string().min(1).default("data/mediatech.db"),
  WEB_DIST: z.string().min(1).default("dist/web"),
  APP_TIMEZONE: z
    .string()
    .min(1)
    .refine(isValidTimeZone, { message: "Fuseau horaire invalide." })
    .default("Europe/Paris"),
  APP_USERNAME: z.string().trim().min(1).default("mediatech"),
  APP_PASSWORD: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").optional(),
  SESSION_COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  GOOGLE_BOOKS_API_KEY: z.string().trim().min(1, "La clé Google Books est vide.").optional(),
  ASSISTANT_API_KEY: z.string().trim().min(1, "La clé du fournisseur IA est vide.").optional(),
  ASSISTANT_AI_ENABLED: z.enum(["true", "false"]).default("true"),
  ASSISTANT_API_BASE_URL: z
    .string()
    .trim()
    .url("L'URL du fournisseur IA est invalide.")
    .optional(),
  ASSISTANT_MODEL: z
    .string()
    .trim()
    .min(1, "Le modèle IA est vide.")
    .max(200, "Le nom du modèle IA est trop long.")
    .optional(),
  ASSISTANT_TRANSCRIPTION_MODEL: z
    .string()
    .trim()
    .min(1, "Le modèle de transcription est vide.")
    .max(200, "Le nom du modèle de transcription est trop long.")
    .optional(),
  ASSISTANT_VISION_MODEL: z
    .string()
    .trim()
    .min(1, "Le modèle de vision est vide.")
    .max(200, "Le nom du modèle de vision est trop long.")
    .optional(),
});

const DEFAULT_ASSISTANT_API_BASE_URL = "https://api.openai.com/v1";

export interface AssistantProviderConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly apiBaseUrl: string;
  readonly transcriptionModel?: string;
  readonly visionModel?: string;
}

export interface AppConfig {
  readonly nodeEnv: NodeEnv;
  readonly host: string;
  readonly port: number;
  readonly databasePath: string;
  readonly webDist: string;
  readonly timezone: string;
  readonly auth: AuthConfig | null;
  readonly secureCookies: boolean;
  readonly googleBooksApiKey?: string;
  readonly assistant?: AssistantProviderConfig;
}

/** Valide les variables d'environnement et retourne une configuration typée. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Configuration invalide (${details})`);
  }
  const aiEnabled = result.data.ASSISTANT_AI_ENABLED === "true";
  if (aiEnabled) {
    if (
      (result.data.ASSISTANT_API_KEY === undefined) !==
      (result.data.ASSISTANT_MODEL === undefined)
    ) {
      throw new Error(
        "Configuration invalide (ASSISTANT_API_KEY et ASSISTANT_MODEL doivent être définis ensemble).",
      );
    }
    if (
      result.data.ASSISTANT_TRANSCRIPTION_MODEL !== undefined &&
      result.data.ASSISTANT_API_KEY === undefined
    ) {
      throw new Error(
        "Configuration invalide (ASSISTANT_TRANSCRIPTION_MODEL nécessite ASSISTANT_API_KEY).",
      );
    }
    if (
      result.data.ASSISTANT_VISION_MODEL !== undefined &&
      result.data.ASSISTANT_API_KEY === undefined
    ) {
      throw new Error(
        "Configuration invalide (ASSISTANT_VISION_MODEL nécessite ASSISTANT_API_KEY).",
      );
    }
  }
  return {
    nodeEnv: result.data.NODE_ENV,
    host: result.data.HOST,
    port: result.data.PORT,
    databasePath: result.data.DATABASE_PATH,
    webDist: result.data.WEB_DIST,
    timezone: result.data.APP_TIMEZONE,
    auth: result.data.APP_PASSWORD
      ? { username: result.data.APP_USERNAME, password: result.data.APP_PASSWORD }
      : null,
    secureCookies: result.data.SESSION_COOKIE_SECURE
      ? result.data.SESSION_COOKIE_SECURE === "true"
      : result.data.NODE_ENV === "production",
    ...(result.data.GOOGLE_BOOKS_API_KEY
      ? { googleBooksApiKey: result.data.GOOGLE_BOOKS_API_KEY }
      : {}),
    ...(aiEnabled &&
    result.data.ASSISTANT_API_KEY !== undefined &&
    result.data.ASSISTANT_MODEL !== undefined
      ? {
          assistant: {
            apiKey: result.data.ASSISTANT_API_KEY,
            model: result.data.ASSISTANT_MODEL,
            apiBaseUrl: result.data.ASSISTANT_API_BASE_URL ?? DEFAULT_ASSISTANT_API_BASE_URL,
            ...(result.data.ASSISTANT_TRANSCRIPTION_MODEL
              ? { transcriptionModel: result.data.ASSISTANT_TRANSCRIPTION_MODEL }
              : {}),
            ...(result.data.ASSISTANT_VISION_MODEL
              ? { visionModel: result.data.ASSISTANT_VISION_MODEL }
              : {}),
          },
        }
      : {}),
  };
}
