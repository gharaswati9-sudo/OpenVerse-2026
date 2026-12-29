import type { Instrumentation } from "next";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { env } = await import("@/lib/env");
    if (!env.SENTRY_DSN && !env.NEXT_PUBLIC_SENTRY_DSN) return;
    const { initServerSentry } = await import("@/lib/observability/sentry");
    initServerSentry();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("@/lib/env");
  if (!env.SENTRY_DSN && !env.NEXT_PUBLIC_SENTRY_DSN) return;
  const { captureRequestError } = await import("@sentry/nextjs");
  await captureRequestError(...args);
};
