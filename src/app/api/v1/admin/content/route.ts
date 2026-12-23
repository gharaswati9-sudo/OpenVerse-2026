import { ok, route } from "@/lib/api";
import { requireApiModerator } from "@/modules/moderation/admin-guard";
import * as moderationService from "@/modules/moderation/service";

export const GET = route(async (request) => {
  const actor = await requireApiModerator();
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await moderationService.listAdminContent(actor.userId, query);
  return ok(result.items, { nextCursor: result.nextCursor });
});
