import { ok, requireApiUser, route } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import * as gamesService from "@/modules/games/service";

export const GET = route<{ slug: string }>(async (_request, context) => {
  await requireApiUser();
  const { slug } = await context.params;
  const game = await gamesService.getActiveGameBySlug(slug);
  if (!game) throw new NotFoundError("Game not found.");
  return ok(game);
});
