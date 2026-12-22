import { ok, requireApiUser, route } from "@/lib/api";
import * as safetyService from "@/modules/safety/service";

export const DELETE = route<{ id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const mutes = await safetyService.unmuteById(session.userId, id);
  return ok(mutes);
});
