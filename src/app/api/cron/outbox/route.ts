import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { processOutbox } from "@/modules/communication/outbox";

export const dynamic = "force-dynamic";

type AuthState = "ok" | "missing" | "unauthorized";

function checkCronAuth(request: Request): AuthState {
  const secret = env.CRON_SECRET;
  if (!secret) return "missing";
  const authorization = request.headers.get("authorization");
  const bearer =
    authorization && authorization.toLowerCase().startsWith("bearer ")
      ? authorization.slice(7).trim()
      : null;
  const provided = bearer ?? request.headers.get("x-cron-secret")?.trim() ?? "";
  if (!provided) return "unauthorized";
  const providedBuffer = Buffer.from(provided, "utf8");
  const secretBuffer = Buffer.from(secret, "utf8");
  if (providedBuffer.length !== secretBuffer.length) return "unauthorized";
  return timingSafeEqual(providedBuffer, secretBuffer) ? "ok" : "unauthorized";
}

async function handle(request: Request): Promise<NextResponse> {
  const auth = checkCronAuth(request);
  if (auth === "missing") {
    return NextResponse.json(
      {
        error: {
          code: "CRON_NOT_CONFIGURED",
          message: "The outbox worker secret is not configured.",
        },
      },
      { status: 503 },
    );
  }
  if (auth === "unauthorized") {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Invalid cron secret." } },
      { status: 401 },
    );
  }
  try {
    const result = await processOutbox();
    return NextResponse.json({ data: result, nextCursor: null });
  } catch {
    console.error("[cron] outbox worker failed");
    return NextResponse.json(
      {
        error: {
          code: "OUTBOX_FAILED",
          message: "The outbox worker could not complete this run.",
        },
      },
      { status: 500 },
    );
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  return handle(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handle(request);
}
