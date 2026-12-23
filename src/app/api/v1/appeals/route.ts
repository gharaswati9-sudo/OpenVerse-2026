import { AppError, UnauthorizedError } from "@/lib/errors";
import { getAccountStanding, isAccountDeleted } from "@/lib/account-status";
import { getAppSession } from "@/lib/session";
import { ok, parseJsonBody, route } from "@/lib/api";
import * as moderationService from "@/modules/moderation/service";

async function requireAppealUser() {
  const session = await getAppSession();
  if (!session) throw new UnauthorizedError();
  const standing = await getAccountStanding(session.userId);
  if (isAccountDeleted(standing)) throw new UnauthorizedError();
  if (!session.onboardedAt || !session.username) {
    throw new AppError("ONBOARDING_REQUIRED", "Finish onboarding first.", 403);
  }
  return {
    ...session,
    suspended: Boolean(standing.suspendedUntil && standing.suspendedUntil > new Date()),
  };
}

export const GET = route(async () => {
  const session = await requireAppealUser();
  const [appeals, actions] = await Promise.all([
    moderationService.listOwnAppeals(session.userId),
    moderationService.listOwnModerationActions(session.userId),
  ]);
  return ok({ appeals, actions });
});

export const POST = route(async (request) => {
  const session = await requireAppealUser();
  const body = await parseJsonBody(request);
  return ok(await moderationService.createAppeal(session.userId, body), { status: 201 });
});
