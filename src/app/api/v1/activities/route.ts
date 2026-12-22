import { ok, parseJsonBody, parseQuery, requireApiUser, route } from "@/lib/api";
import * as activitiesService from "@/modules/activities/service";
import { activityListQuerySchema } from "@/modules/activities/schema";

export const GET = route(async (request) => {
  const session = await requireApiUser();
  const url = new URL(request.url);
  const query = parseQuery(activityListQuerySchema, url.searchParams);
  const result = await activitiesService.listActivities(session.userId, query);
  return ok(result.items, { nextCursor: result.nextCursor });
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const detail = await activitiesService.createActivity(session.userId, body);
  return ok(detail, { status: 201 });
});
