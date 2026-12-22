import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as activitiesService from "@/modules/activities/service";

export const POST = route<{ id: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  const detail = await activitiesService.cancelActivity(session.userId, id, body);
  return ok(detail);
});
