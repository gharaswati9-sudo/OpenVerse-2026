export interface ActionState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[]>;
  retryAfterSeconds?: number;
}

export const idleState: ActionState = { ok: false };

export function isNextRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

export function fieldError(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "fieldErrors" in error &&
    typeof (error as { fieldErrors?: unknown }).fieldErrors === "object"
  ) {
    const fieldErrors = (error as { fieldErrors?: Record<string, string[]> }).fieldErrors;
    const first = fieldErrors ? Object.values(fieldErrors)[0]?.[0] : undefined;
    return first;
  }
  return undefined;
}
