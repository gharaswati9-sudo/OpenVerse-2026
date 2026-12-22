"use client";

import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  showRetry?: boolean;
}

export function ErrorState({
  title = "Something went wrong",
  description = "We could not load this part. Try again in a moment.",
  onRetry,
  showRetry = true,
}: ErrorStateProps) {
  return (
    <div className="state-box state-error" role="alert">
      <span className="state-icon" aria-hidden="true">
        !
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {showRetry && onRetry ? (
        <Button variant="primary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
