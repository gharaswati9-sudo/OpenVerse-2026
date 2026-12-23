import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as questsService from "@/modules/quests/service";

export const GET = route(async (request) => {
  const session = await requireApiUser();
  const url = new URL(request.url);
  return ok(await questsService.listProblems(session.userId, Object.fromEntries(url.searchParams)));
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const problem = await questsService.createProblem(session.userId, body);
  return ok(problem, { status: 201 });
});
