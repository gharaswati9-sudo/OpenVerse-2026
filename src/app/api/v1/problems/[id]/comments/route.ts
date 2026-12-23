import { ok, parseJsonBody, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as questsService from "@/modules/quests/service";

export const POST = route(async (request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  const comment = await questsService.addProblemComment(session.userId, id, body);
  return ok(comment, { status: 201 });
});
