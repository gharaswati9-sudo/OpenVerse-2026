"use client";

import { useEffect } from "react";
import {captureClientError} from "@/instrumentation-client";
import "./globals.css";

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureClientError(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main id="main-content" className="auth-page">
          <div className="auth-wrap">
            <div className="state-box state-error" role="alert">
              <h1>Something went wrong</h1>
              <p>The page could not load. Try again, or come back in a moment.</p>
              <button type="button" className="btn btn-primary" onClick={reset}>
                Try again
              </button>
            </div>
            {error.digest ? <p className="auth-note">Reference: {error.digest}</p> : null}
          </div>
        </main>
      </body>
    </html>
  );
}
