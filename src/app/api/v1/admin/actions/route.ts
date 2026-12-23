import { ok, parseJsonBody, route } from "@/lib/api";
import { requireApiModerator } from "@/modules/moderation/admin-guard";
import * as moderationService from "@/modules/moderation/service";

export const POST = route(async (request) => {
  const actor = await requireApiModerator();
  const body = await parseJsonBody(request);
  return ok(await moderationService.performModerationAction(actor.userId, body), {
    status: 201,
  });
});
