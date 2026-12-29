import { init, captureException, captureRouterTransitionStart } from "@sentry/nextjs";
import { scrubSentryEvent } from "./scrub";
import { parsePublicEnv } from "@/lib/env-schema";

export function startMonitoring(dsn: string) {
  const publicEnv = parsePublicEnv({ NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_SENTRY_DSN: dsn });
  init({
    dsn,
    environment: publicEnv.NODE_ENV,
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
    tracesSampleRate: publicEnv.NODE_ENV === "production" ? 0.1 : 1.0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
  });

  return { captureException, captureRouterTransitionStart };
}
