import { timingSafeEqual } from "node:crypto";
import { ok, route } from "@/lib/api";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { logEvent } from "@/lib/observability";
import { processOutbox } from "@/modules/communication/outbox";

export const dynamic = "force-dynamic";

function assertCronAuthorized(request: Request): void {
  const secret = env.CRON_SECRET;
  if (!secret) {
    throw new AppError("CRON_NOT_CONFIGURED", "The outbox worker secret is not configured.", 503);
  }
  const authorization = request.headers.get("authorization");
  const bearer =
    authorization && authorization.toLowerCase().startsWith("bearer ")
      ? authorization.slice(7).trim()
      : null;
  const provided = bearer || request.headers.get("x-cron-secret")?.trim();
  if (!provided) throw new AppError("UNAUTHORIZED", "Invalid cron secret.", 401);

  const providedBuffer = Buffer.from(provided, "utf8");
  const secretBuffer = Buffer.from(secret, "utf8");
  if (providedBuffer.length !== secretBuffer.length) {
    throw new AppError("UNAUTHORIZED", "Invalid cron secret.", 401);
  }
  if (!timingSafeEqual(providedBuffer, secretBuffer)) {
    throw new AppError("UNAUTHORIZED", "Invalid cron secret.", 401);
  }
}

export const GET = route(async (request) => {
  assertCronAuthorized(request);
  try {
    return ok(await processOutbox());
  } catch (error) {
    logEvent("error", "cron.outbox_failed", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    throw new AppError("OUTBOX_FAILED", "The outbox worker could not complete this run.", 500);
  }
});

export const POST = GET;
