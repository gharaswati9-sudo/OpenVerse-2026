import "server-only";
import * as Sentry from "@sentry/nextjs";
import { env } from "@/lib/env";
import { scrubSentryEvent } from "./scrub";

export function sentryEnabled(): boolean {
  return Boolean(env.SENTRY_DSN || env.NEXT_PUBLIC_SENTRY_DSN);
}

/**
 * Optional Sentry server-side error tracking. No-op when no DSN is configured.
 * Tracing stays low in production and telemetry is scrubbed before sending.
 */
export function initServerSentry(): boolean {
  const dsn = env.SENTRY_DSN || env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment: env.NODE_ENV,
    // Next/Turbopack does not bundle Sentry's optional channel-injection hooks.
    enableRuntimeChannelInjection: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    tracesSampleRate: env.NODE_ENV === "production" ? 0.1 : 1.0,
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
  });
  return true;
}

export function captureServerException(
  error: unknown,
  context: { requestId?: string; code?: string; event?: string } = {},
): void {
  if (!sentryEnabled()) return;
  Sentry.withScope((scope) => {
    if (context.requestId) scope.setTag("requestId", context.requestId);
    if (context.code) scope.setTag("code", context.code);
    if (context.event) scope.setTag("event", context.event);
    Sentry.captureException(error);
  });
}
