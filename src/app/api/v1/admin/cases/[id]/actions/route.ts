import { ok, parseJsonBody, route } from "@/lib/api";
import { requireApiModerator } from "@/modules/moderation/admin-guard";
import * as moderationService from "@/modules/moderation/service";

export const POST = route<{ id: string }>(async (request, context) => {
  const actor = await requireApiModerator();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  return ok(await moderationService.performCaseAction(actor.userId, id, body), { status: 201 });
});
