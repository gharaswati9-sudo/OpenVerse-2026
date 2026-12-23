import "server-only";
import { timingSafeEqual } from "node:crypto";
import { ok, route } from "@/lib/api";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import * as gamesService from "@/modules/games/service";

export const dynamic = "force-dynamic";

function constantTimeEquals(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function assertCronAuthorized(request: Request): void {
  const secret = env.CRON_SECRET;
  if (!secret) {
    throw new AppError("CRON_NOT_CONFIGURED", "Cron processing is not configured.", 503);
  }
  const authorization = request.headers.get("authorization");
  const bearer =
    authorization && authorization.toLowerCase().startsWith("bearer ")
      ? authorization.slice(7).trim()
      : null;
  const provided = bearer || request.headers.get("x-cron-secret");
  if (!provided || !constantTimeEquals(provided, secret)) {
    throw new AppError("UNAUTHORIZED", "Cron secret is invalid.", 401);
  }
}

export const GET = route(async (request) => {
  assertCronAuthorized(request);
  const result = await gamesService.dispatchGameEventNotifications(new Date());
  return ok(result);
});
