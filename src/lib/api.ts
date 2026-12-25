import "server-only";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { AppError, RateLimitedError, UnauthorizedError } from "@/lib/errors";
import { logEvent } from "@/lib/observability";
import { captureServerException } from "@/lib/observability/sentry";
import { getAppSession, type AppSession } from "@/lib/session";
import { getAccountStanding, isAccountDeleted, isActivelySuspended } from "@/lib/account-status";

const PRIVATE_NO_STORE = "private, no-store";

export type RouteContext<P = Record<string, string>> = { params: Promise<P> };

export function requestIdFor(request: Request): string {
  const fromHeader = request.headers.get("x-request-id");
  return fromHeader && fromHeader.trim() ? fromHeader.trim().slice(0, 64) : randomUUID();
}

export function ok<T>(
  data: T,
  options: { nextCursor?: string | null; status?: number; requestId?: string } = {},
): NextResponse {
  return NextResponse.json(
    { data, nextCursor: options.nextCursor ?? null },
    {
      status: options.status ?? 200,
      headers: {
        "Cache-Control": PRIVATE_NO_STORE,
        ...(options.requestId ? { "x-request-id": options.requestId } : {}),
      },
    },
  );
}

export function errorResponse(error: unknown, requestId: string = randomUUID()): NextResponse {
  if (error instanceof RateLimitedError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, requestId } },
      {
        status: 429,
        headers: {
          "Retry-After": String(error.retryAfterSeconds),
          "Cache-Control": PRIVATE_NO_STORE,
          "x-request-id": requestId,
        },
      },
    );
  }
  if (error instanceof AppError) {
    const body: Record<string, unknown> = {
      code: error.code,
      message: error.message,
      requestId,
    };
    if (error.fieldErrors) body.fieldErrors = error.fieldErrors;
    return NextResponse.json(
      { error: body },
      {
        status: error.status,
        headers: { "Cache-Control": PRIVATE_NO_STORE, "x-request-id": requestId },
      },
    );
  }
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "unknown")
      : "unknown";
  const errorName = error instanceof Error ? error.name : "unknown";
  logEvent("error", "api.unhandled_error", { code, errorName, requestId });
  captureServerException(error, { requestId, code, event: "api.unhandled_error" });
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL",
        message: "Something went wrong on our side. Try again.",
        requestId,
      },
    },
    {
      status: 500,
      headers: { "Cache-Control": PRIVATE_NO_STORE, "x-request-id": requestId },
    },
  );
}

/** Cookie-authenticated writes must come from our own origin (CSRF defence). */
export function assertSameOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // ignore malformed URL
  }
  for (const candidate of [env.APP_URL, env.NEXT_PUBLIC_APP_URL]) {
    try {
      allowed.add(new URL(candidate).origin);
    } catch {
      // ignore malformed URL
    }
  }
  const origin = request.headers.get("origin");
  if (origin) {
    if (!allowed.has(origin)) {
      throw new AppError("CSRF_BLOCKED", "Request origin is not allowed.", 403);
    }
    return;
  }
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return;
  throw new AppError("CSRF_BLOCKED", "Request origin is not allowed.", 403);
}

export async function requireApiUser(): Promise<AppSession> {
  const session = await getAppSession();
  if (!session) throw new UnauthorizedError();
  if (session.accountState) {
    if (session.accountState.deleted) throw new UnauthorizedError();
    if (session.accountState.suspended) {
      throw new AppError("ACCOUNT_SUSPENDED", "Your account is temporarily suspended.", 403);
    }
  } else {
    const standing = await getAccountStanding(session.userId);
    if (isAccountDeleted(standing)) throw new UnauthorizedError();
    if (isActivelySuspended(standing)) {
      throw new AppError("ACCOUNT_SUSPENDED", "Your account is temporarily suspended.", 403);
    }
  }
  if (!session.onboardedAt || !session.username) {
    throw new AppError("ONBOARDING_REQUIRED", "Finish onboarding first.", 403);
  }
  return session;
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    const text = await request.text();
    if (!text.trim()) return {};
    return JSON.parse(text);
  } catch {
    throw new AppError("INVALID_JSON", "Send a valid JSON body.", 422);
  }
}

type Handler<P> = (
  request: Request,
  context: RouteContext<P>,
  requestId: string,
) => Promise<NextResponse>;

/** Wraps a route handler with request id, CSRF origin check and the standard error envelope. */
export function route<P = Record<string, string>>(handler: Handler<P>) {
  return async (request: Request, context: RouteContext<P>): Promise<NextResponse> => {
    const requestId = requestIdFor(request);
    try {
      assertSameOrigin(request);
      const response = await handler(request, context, requestId);
      if (!response.headers.has("x-request-id")) response.headers.set("x-request-id", requestId);
      if (!response.headers.has("Cache-Control")) {
        response.headers.set("Cache-Control", PRIVATE_NO_STORE);
      }
      return response;
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}

/** Parses query params with a Zod schema and turns failures into 422s. */
export function parseQuery<T>(
  schema: {
    safeParse: (
      input: unknown,
    ) =>
      | { success: true; data: T }
      | { success: false; error: { issues: Array<{ path: PropertyKey[]; message: string }> } };
  },
  searchParams: URLSearchParams,
): T {
  const raw: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    if (!(key in raw)) raw[key] = value;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.map(String).join(".") || "query";
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
    throw new AppError("INVALID_INPUT", "Check the highlighted fields.", 422, fieldErrors);
  }
  return parsed.data;
}
