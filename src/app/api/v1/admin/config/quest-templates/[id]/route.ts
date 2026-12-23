import { ok, parseJsonBody, route } from "@/lib/api";
import { requireApiAdmin } from "@/modules/moderation/admin-guard";
import * as moderationService from "@/modules/moderation/service";

export const PATCH = route<{ id: string }>(async (request, context) => {
  const actor = await requireApiAdmin();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  return ok(await moderationService.updateQuestTemplate(actor.userId, id, body));
});
