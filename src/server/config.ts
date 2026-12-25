import { z } from "zod";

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
});

export interface AppConfig {
  readonly nodeEnv: NodeEnv;
  readonly host: string;
  readonly port: number;
  readonly databasePath: string;
  readonly webDist: string;
  readonly timezone: string;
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
  return {
    nodeEnv: result.data.NODE_ENV,
    host: result.data.HOST,
    port: result.data.PORT,
    databasePath: result.data.DATABASE_PATH,
    webDist: result.data.WEB_DIST,
    timezone: result.data.APP_TIMEZONE,
  };
}
