import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as moderationService from "@/modules/moderation/service";

/**
 * Service-enforced moderation endpoint. Platform moderators/admins can act
 * platform-wide; Zone owners/leaders/moderators can only take Zone-scoped
 * actions inside their own Zone. Never trust client-sent roles.
 */
export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  return ok(await moderationService.performModerationAction(session.userId, body), {
    status: 201,
  });
});
