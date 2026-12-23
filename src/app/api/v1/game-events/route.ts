import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as gamesService from "@/modules/games/service";

export const GET = route(async (request) => {
  const session = await requireApiUser();
  const url = new URL(request.url);
  const result = await gamesService.listGameEvents(
    session.userId,
    Object.fromEntries(url.searchParams),
  );
  return ok(result.items, { nextCursor: result.nextCursor });
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const event = await gamesService.createGameEvent(session.userId, body);
  return ok(event, { status: 201 });
});
