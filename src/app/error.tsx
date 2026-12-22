"use client";

import { ErrorState } from "@/components/states/ErrorState";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" className="auth-page">
      <div className="auth-wrap">
        <ErrorState
          title="Something went wrong"
          description="The page could not load. Try again, or come back in a moment."
          onRetry={reset}
        />
        {error.digest ? <p className="auth-note">Reference: {error.digest}</p> : null}
      </div>
    </main>
  );
}
