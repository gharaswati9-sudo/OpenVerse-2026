import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalText = z.preprocess(emptyToUndefined, z.string().trim().optional());

const optionalUrl = z.preprocess(emptyToUndefined, z.string().trim().url().optional());

const textWithDefault = (fallback: string) =>
  z.preprocess(emptyToUndefined, z.string().trim().default(fallback));

const flag = z.preprocess(
  (value) => {
    if (typeof value !== "string" || value.trim() === "") return "false";
    return value.trim().toLowerCase();
  },
  z.enum(["true", "false"]).transform((value) => value === "true"),
);

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().trim().url().default("http://localhost:3000"),
  APP_URL: z.string().trim().url().default("http://localhost:3000"),
  AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  AUTH_GOOGLE_CLIENT_ID: optionalText,
  AUTH_GOOGLE_CLIENT_SECRET: optionalText,
  AUTH_GOOGLE_REDIRECT_URI: optionalUrl,
  NEON_DATABASE_URL: z.string().trim().url("must be a valid Postgres connection string"),
  NEON_DATABASE_URL_UNPOOLED: z.string().trim().url("must be a valid Postgres connection string"),
  TEST_DATABASE_URL: optionalUrl,
  CLOUDINARY_CLOUD_NAME: optionalText,
  CLOUDINARY_API_KEY: optionalText,
  CLOUDINARY_API_SECRET: optionalText,
  RESEND_API_KEY: optionalText,
  EMAIL_FROM: optionalText,
  NEXT_PUBLIC_MAPTILER_KEY: optionalText,
  GEOCODING_PROVIDER: textWithDefault("geoapify"),
  GEOCODING_API_KEY: optionalText,
  REALTIME_PROVIDER: optionalText,
  REALTIME_APP_ID: optionalText,
  REALTIME_API_KEY: optionalText,
  REALTIME_API_SECRET: optionalText,
  LIVEKIT_URL: optionalText,
  LIVEKIT_API_KEY: optionalText,
  LIVEKIT_API_SECRET: optionalText,
  SENTRY_DSN: optionalText,
  NEXT_PUBLIC_SENTRY_DSN: optionalText,
  CRON_SECRET: optionalText,
  WEBHOOK_SIGNING_SECRET: optionalText,
  RATE_LIMIT_BACKEND_URL: optionalUrl,
  FEATURE_REALTIME_CHAT: flag,
  FEATURE_LIVE_ROOMS: flag,
  FEATURE_PEOPLE_RADAR: flag,
});

export type Env = z.infer<typeof envSchema>;

export const publicEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_SENTRY_DSN: optionalText,
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function parsePublicEnv(input: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse(input);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid public environment configuration: ${problems}`);
  }
  return result.data;
}

export function parseEnv(input: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(input);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${problems}`);
  }
  return result.data;
}

export function isGoogleAuthConfigured(
  env: Pick<Env, "AUTH_GOOGLE_CLIENT_ID" | "AUTH_GOOGLE_CLIENT_SECRET">,
): boolean {
  return Boolean(env.AUTH_GOOGLE_CLIENT_ID && env.AUTH_GOOGLE_CLIENT_SECRET);
}
