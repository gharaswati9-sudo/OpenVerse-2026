import { ok, parseJsonBody, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as questsService from "@/modules/quests/service";

export const POST = route(async (request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  return ok(await questsService.inviteTeamMember(session.userId, id, body), { status: 201 });
});
