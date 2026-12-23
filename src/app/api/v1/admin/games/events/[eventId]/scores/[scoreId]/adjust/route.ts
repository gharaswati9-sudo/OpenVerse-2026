import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as gamesService from "@/modules/games/service";

export const POST = route<{ eventId: string; scoreId: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { eventId, scoreId } = await context.params;
  const body = await parseJsonBody(request);
  return ok(await gamesService.adjustScore(session.userId, eventId, scoreId, body));
});
