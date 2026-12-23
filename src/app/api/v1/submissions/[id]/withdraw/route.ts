import { ok, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as questsService from "@/modules/quests/service";

export const POST = route(async (_request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  return ok(await questsService.withdrawSubmission(session.userId, id));
});
