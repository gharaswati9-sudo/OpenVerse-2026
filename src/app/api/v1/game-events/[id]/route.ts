import { ok, requireApiUser, route } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import * as gamesService from "@/modules/games/service";

export const GET = route<{ id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const detail = await gamesService.getGameEventDetail(session.userId, id);
  if (!detail) throw new NotFoundError("Game event not found.");
  return ok(detail);
});
