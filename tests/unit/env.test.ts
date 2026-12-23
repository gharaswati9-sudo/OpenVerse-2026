import { describe, expect, it } from "vitest";
import { isGoogleAuthConfigured, parseEnv, parsePublicEnv } from "@/lib/env-schema";

const base = {
  AUTH_SECRET: "a".repeat(32),
  NEON_DATABASE_URL: "postgresql://user:pass@localhost:5432/zonbify",
  NEON_DATABASE_URL_UNPOOLED: "postgresql://user:pass@localhost:5432/zonbify",
};

describe("environment validation", () => {
  it("parses a minimal valid environment with defaults", () => {
    const env = parseEnv(base);
    expect(env.NODE_ENV).toBe("development");
    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(env.FEATURE_LIVE_ROOMS).toBe(false);
    expect(env.FEATURE_REALTIME_CHAT).toBe(false);
    expect(env.FEATURE_PEOPLE_RADAR).toBe(false);
    expect(env.AUTH_GOOGLE_CLIENT_ID).toBeUndefined();
    expect(env.GEOCODING_PROVIDER).toBe("geoapify");
  });

  it("fails fast when the auth secret is short", () => {
    expect(() => parseEnv({ ...base, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
  });

  it("fails fast when database URLs are missing or invalid", () => {
    expect(() => parseEnv({ ...base, NEON_DATABASE_URL: "" })).toThrow(/NEON_DATABASE_URL/);
    expect(() => parseEnv({ ...base, NEON_DATABASE_URL_UNPOOLED: "not a url" })).toThrow(
      /NEON_DATABASE_URL_UNPOOLED/,
    );
  });

  it("treats empty optional values as undefined", () => {
    const env = parseEnv({
      ...base,
      AUTH_GOOGLE_CLIENT_ID: "",
      AUTH_GOOGLE_CLIENT_SECRET: "  ",
      AUTH_GOOGLE_REDIRECT_URI: "",
      TEST_DATABASE_URL: "",
    });
    expect(env.AUTH_GOOGLE_CLIENT_ID).toBeUndefined();
    expect(env.AUTH_GOOGLE_CLIENT_SECRET).toBeUndefined();
    expect(env.AUTH_GOOGLE_REDIRECT_URI).toBeUndefined();
    expect(env.TEST_DATABASE_URL).toBeUndefined();
  });

  it("parses Google configuration and redirect URI", () => {
    const env = parseEnv({
      ...base,
      FEATURE_PEOPLE_RADAR: "TRUE",
      AUTH_GOOGLE_CLIENT_ID: "client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "client-secret",
      AUTH_GOOGLE_REDIRECT_URI: "http://localhost:3000/api/auth/callback/google",
    });
    expect(env.FEATURE_PEOPLE_RADAR).toBe(true);
    expect(env.AUTH_GOOGLE_REDIRECT_URI).toBe("http://localhost:3000/api/auth/callback/google");
    expect(isGoogleAuthConfigured(env)).toBe(true);
    expect(isGoogleAuthConfigured(parseEnv(base))).toBe(false);
  });

  it("validates the Google redirect URI when provided", () => {
    expect(() => parseEnv({ ...base, AUTH_GOOGLE_REDIRECT_URI: "not a url" })).toThrow(
      /AUTH_GOOGLE_REDIRECT_URI/,
    );
  });

  it("parses only the public monitoring env needed by the browser", () => {
    const publicEnv = parsePublicEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_SENTRY_DSN: "https://public@example.ingest.sentry.io/1",
    });
    expect(publicEnv.NODE_ENV).toBe("production");
    expect(publicEnv.NEXT_PUBLIC_SENTRY_DSN).toBe("https://public@example.ingest.sentry.io/1");
    expect(parsePublicEnv({ NEXT_PUBLIC_SENTRY_DSN: "" })).toEqual({
      NODE_ENV: "development",
      NEXT_PUBLIC_SENTRY_DSN: undefined,
    });
  });

  it("reads only the MapTiler key and Geoapify settings from env", () => {
    const env = parseEnv({
      ...base,
      NEXT_PUBLIC_MAPTILER_KEY: "maptiler-key",
      GEOCODING_PROVIDER: "geoapify",
      GEOCODING_API_KEY: "geoapify-key",
    });
    expect(env.NEXT_PUBLIC_MAPTILER_KEY).toBe("maptiler-key");
    expect(env.GEOCODING_PROVIDER).toBe("geoapify");
    expect(env.GEOCODING_API_KEY).toBe("geoapify-key");
  });
});
