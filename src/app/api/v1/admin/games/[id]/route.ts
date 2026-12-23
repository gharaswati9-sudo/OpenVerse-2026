import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as gamesService from "@/modules/games/service";

export const PATCH = route<{ id: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  return ok(await gamesService.updateAdminGame(session.userId, id, body));
});
