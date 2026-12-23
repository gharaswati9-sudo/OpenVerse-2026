import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { createGameSessionSchema } from "@/modules/games/schema";
import * as gamesService from "@/modules/games/service";

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const parsed = createGameSessionSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const [key, messages] of Object.entries(parsed.error.flatten().fieldErrors)) {
      if (messages && messages.length > 0) fieldErrors[key] = messages;
    }
    throw new AppError("INVALID_INPUT", "Pick a valid game event.", 422, fieldErrors);
  }
  const created = await gamesService.createGameSession(session.userId, parsed.data.eventId);
  return ok(created, { status: 201 });
});
