"use client";

import { useEffect, useRef } from "react";
import type { ApiFailure } from "@/lib/client-api";
import { fieldErrorEntries, type FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/utils";

interface FormErrorSummaryProps {
  title: string;
  message?: string;
  fieldErrors?: FieldErrors;
  failure?: ApiFailure | null;
  id?: string;
  className?: string;
}

export function FormErrorSummary({
  title,
  message,
  fieldErrors,
  failure,
  id,
  className,
}: FormErrorSummaryProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const resolvedMessage = failure ? failure.message : message;
  const resolvedErrors = failure ? failure.fieldErrors : fieldErrors;
  const entries = fieldErrorEntries(resolvedErrors);
  const missingEntries = entries.filter(
    (entry) => !resolvedMessage || !resolvedMessage.includes(entry.message),
  );

  useEffect(() => {
    if (!failure && !message) return;
    summaryRef.current?.focus();
  }, [failure, message]);

  if (!failure && !message && entries.length === 0) return null;

  return (
    <div
      ref={summaryRef}
      id={id}
      className={cn("state-box state-denied form-error-summary", className)}
      role="alert"
      tabIndex={-1}
    >
      <h3>{title}</h3>
      {resolvedMessage ? <p>{resolvedMessage}</p> : null}
      {missingEntries.length > 0 ? (
        <ul className="form-error-list">
          {missingEntries.map((entry, index) => (
            <li key={`${entry.field}-${index}`}>
              <strong>{entry.label}:</strong> {entry.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
