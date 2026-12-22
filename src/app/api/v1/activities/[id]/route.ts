import { ok, requireApiUser, route } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import * as activitiesService from "@/modules/activities/service";

export const GET = route<{ id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const detail = await activitiesService.getActivityById(session.userId, id);
  if (!detail) throw new NotFoundError("Activity not found.");
  return ok(detail);
});
