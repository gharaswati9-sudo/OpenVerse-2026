type Transition = typeof import("@sentry/nextjs").captureRouterTransitionStart;
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
const sdkReady = dsn
  ? import("@/lib/observability/browser")
      .then(({ startMonitoring }) => startMonitoring(dsn))
      .catch(() => undefined)
  : undefined;

export function onRouterTransitionStart(...args: Parameters<Transition>) {
  void sdkReady?.then((sdk) => sdk?.captureRouterTransitionStart(...args));
}

export function captureClientError(error: Error) {
  void sdkReady?.then((sdk) => sdk?.captureException(error));
}
