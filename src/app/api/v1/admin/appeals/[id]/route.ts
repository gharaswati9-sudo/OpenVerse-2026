import { ok, parseJsonBody, route } from "@/lib/api";
import { requireApiModerator } from "@/modules/moderation/admin-guard";
import * as moderationService from "@/modules/moderation/service";

export const GET = route<{ id: string }>(async (_request, context) => {
  const actor = await requireApiModerator();
  const { id } = await context.params;
  return ok(await moderationService.getAppealDetail(actor.userId, id));
});

export const PATCH = route<{ id: string }>(async (request, context) => {
  const actor = await requireApiModerator();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  return ok(await moderationService.reviewAppeal(actor.userId, id, body));
});
