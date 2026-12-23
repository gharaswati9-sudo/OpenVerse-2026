import { ok, parseJsonBody, route } from "@/lib/api";
import { requireApiAdmin } from "@/modules/moderation/admin-guard";
import * as moderationService from "@/modules/moderation/service";

export const POST = route(async (request) => {
  const actor = await requireApiAdmin();
  const body = await parseJsonBody(request);
  return ok(await moderationService.createQuestTemplate(actor.userId, body), { status: 201 });
});
