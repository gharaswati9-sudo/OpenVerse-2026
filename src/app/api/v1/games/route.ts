import { ok, requireApiUser, route } from "@/lib/api";
import * as gamesService from "@/modules/games/service";

export const GET = route(async () => {
  await requireApiUser();
  return ok(await gamesService.listActiveGames());
});
