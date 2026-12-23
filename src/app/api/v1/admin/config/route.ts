import { ok, route } from "@/lib/api";
import { requireApiAdmin } from "@/modules/moderation/admin-guard";
import * as moderationService from "@/modules/moderation/service";

export const GET = route(async () => {
  const actor = await requireApiAdmin();
  return ok(await moderationService.getAdminConfig(actor.userId));
});
