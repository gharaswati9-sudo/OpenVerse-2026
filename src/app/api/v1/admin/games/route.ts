import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as gamesService from "@/modules/games/service";

export const GET = route(async () => {
  const session = await requireApiUser();
  return ok(await gamesService.listAdminGames(session.userId));
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const game = await gamesService.createAdminGame(session.userId, body);
  return ok(game, { status: 201 });
});
