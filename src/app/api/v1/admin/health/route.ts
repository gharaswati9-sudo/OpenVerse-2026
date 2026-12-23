import { ok, route } from "@/lib/api";
import { requireApiModerator } from "@/modules/moderation/admin-guard";
import * as moderationService from "@/modules/moderation/service";

export const GET = route(async () => {
  const actor = await requireApiModerator();
  return ok(await moderationService.getAdminHealth(actor.userId));
});
