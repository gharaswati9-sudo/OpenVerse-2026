import { readableErrorMessage } from "@/lib/form-errors";

export interface ApiFailure {
  ok: false;
  status: number;
  code?: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
  retryAfterSeconds?: number;
}

export type ApiResult<T> = { ok: true; data: T; nextCursor: string | null } | ApiFailure;

/** Browser-side fetch helper for our /api/v1 JSON envelope. Never throws on HTTP errors. */
export async function apiRequest<T>(
  url: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<ApiResult<T>> {
  const method = options.method ?? "GET";
  try {
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
    let payload: unknown = null;
    const text = await response.text();
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    if (response.ok && payload && typeof payload === "object" && "data" in payload) {
      const record = payload as { data: T; nextCursor?: string | null };
      return { ok: true, data: record.data, nextCursor: record.nextCursor ?? null };
    }
    const errorRecord =
      payload && typeof payload === "object" && "error" in payload
        ? (
            payload as {
              error?: { code?: string; message?: string; fieldErrors?: Record<string, string[]> };
            }
          ).error
        : undefined;
    const retryAfter = response.headers.get("Retry-After");
    const fieldErrors = errorRecord?.fieldErrors;
    return {
      ok: false,
      status: response.status,
      code: errorRecord?.code,
      message: readableErrorMessage(errorRecord?.message, fieldErrors),
      fieldErrors,
      retryAfterSeconds: retryAfter ? Number(retryAfter) : undefined,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { ok: false, status: 0, code: "ABORTED", message: "Request cancelled." };
    }
    return {
      ok: false,
      status: 0,
      code: "NETWORK",
      message: "Check your connection and try again.",
    };
  }
}

export function firstFieldError(failure: ApiFailure, field: string): string | undefined {
  return failure.fieldErrors?.[field]?.[0];
}
