import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import { createTeamSchema } from "@/modules/quests/schema";
import * as questsService from "@/modules/quests/service";

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = createTeamSchema.parse(await parseJsonBody(request));
  return ok(await questsService.createTeam(session.userId, body), { status: 201 });
});
