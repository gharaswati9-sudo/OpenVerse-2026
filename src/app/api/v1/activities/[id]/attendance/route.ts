import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as activitiesService from "@/modules/activities/service";

export const GET = route<{ id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const sheet = await activitiesService.getAttendanceSheet(session.userId, id);
  return ok(sheet);
});

export const POST = route<{ id: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  const result = await activitiesService.markAttendance(session.userId, id, body);
  return ok(result);
});
