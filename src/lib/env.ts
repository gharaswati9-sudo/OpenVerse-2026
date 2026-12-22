import "server-only";
import { isGoogleAuthConfigured, parseEnv } from "@/lib/env-schema";

export const env = parseEnv(process.env);

export const googleAuthConfigured = isGoogleAuthConfigured(env);
