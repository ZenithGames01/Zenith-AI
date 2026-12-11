import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { z } from "zod";

const optionalValue = z.string().trim().transform((value) => value || undefined).optional();
const originSchema = z.url({ protocol: /^https?$/ }).transform((origin) => new URL(origin).origin);
const originsSchema = z.string().default("").transform((value) =>
  value.split(",").map((origin) => origin.trim()).filter(Boolean),
).pipe(z.array(originSchema));
export const modelReleasePhases = ["beta", "release", "update-1", "update-2", "update-3", "update-4", "update-5", "update-6"] as const;
export type ModelReleasePhase = typeof modelReleasePhases[number];

const envSchema = z.object({
  HOST: optionalValue.transform((value) => value ?? "127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_PATH: optionalValue.transform((value) => value ?? "data/zenith.sqlite"),
  JWT_SECRET: optionalValue.pipe(z.string().min(32).optional()),
  JWT_SECRET_FILE: optionalValue,
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  CORS_ORIGINS: originsSchema,
  PROVIDER_ALLOWED_ORIGINS: originsSchema,
  MODEL_RELEASE_PHASE: z.enum(modelReleasePhases).default("beta"),
  MODERATION_BLOCKLIST: z.string().max(8192).default(""),
  ADMIN_EMAIL: optionalValue.pipe(z.email().optional()).transform((value) => value?.toLowerCase()),
  ADMIN_REGISTRATION_TOKEN: optionalValue.pipe(z.string().min(32).optional()),
}).refine((env) => !env.ADMIN_EMAIL || env.ADMIN_REGISTRATION_TOKEN, {
  message: "Set ADMIN_REGISTRATION_TOKEN when ADMIN_EMAIL is configured.",
  path: ["ADMIN_REGISTRATION_TOKEN"],
});

export function parseConfig(env: NodeJS.ProcessEnv, projectRoot: string) {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Check the backend environment configuration. ${details.join(" ")}`);
  }

  const values = result.data;
  const databasePath = values.DATABASE_PATH === ":memory:"
    ? ":memory:"
    : resolve(projectRoot, values.DATABASE_PATH);
  return {
    host: values.HOST,
    port: values.PORT,
    databasePath,
    jwtSecret: values.JWT_SECRET,
    jwtSecretFile: values.JWT_SECRET_FILE
      ? resolve(projectRoot, values.JWT_SECRET_FILE)
      : `${databasePath}.jwt-secret`,
    trustProxyHops: values.TRUST_PROXY_HOPS,
    corsOrigins: new Set(values.CORS_ORIGINS),
    providerOrigins: new Set(values.PROVIDER_ALLOWED_ORIGINS),
    modelReleasePhase: values.MODEL_RELEASE_PHASE,
    moderationBlocklist: values.MODERATION_BLOCKLIST,
    adminEmail: values.ADMIN_EMAIL,
    adminRegistrationToken: values.ADMIN_REGISTRATION_TOKEN,
  };
}

export type AppConfig = ReturnType<typeof parseConfig>;

export function loadConfig(): AppConfig {
  // npm runs the backend scripts from the backend package directory.
  const projectRoot = resolve("..");
  loadDotenv({ path: resolve(projectRoot, ".env"), quiet: true });
  return parseConfig(process.env, projectRoot);
}
