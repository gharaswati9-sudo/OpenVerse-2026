import { ok, requireApiUser, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import * as gamesService from "@/modules/games/service";

export const GET = route<{ id: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!token) {
    throw new AppError("INVALID_INPUT", "A session token is required.", 422, {
      token: ["A session token is required."],
    });
  }
  return ok(await gamesService.getGameSession(session.userId, id, token));
});
