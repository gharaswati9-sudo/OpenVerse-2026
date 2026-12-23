import { ok, parseJsonBody, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as questsService from "@/modules/quests/service";

export const POST = route(async (request, context: RouteContext<{ invitationId: string }>) => {
  const session = await requireApiUser();
  const { invitationId } = await context.params;
  const body = await parseJsonBody(request);
  return ok(await questsService.respondTeamInvitation(session.userId, invitationId, body));
});
