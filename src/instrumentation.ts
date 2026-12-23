import * as Sentry from "@sentry/nextjs";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initServerSentry } = await import("@/lib/observability/sentry");
    initServerSentry();
  }
}

export const onRequestError = Sentry.captureRequestError;
