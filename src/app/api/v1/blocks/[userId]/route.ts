import { ok, requireApiUser, route } from "@/lib/api";
import * as safetyService from "@/modules/safety/service";

export const DELETE = route<{ userId: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { userId } = await context.params;
  const blocked = await safetyService.unblockUser(session.userId, userId);
  return ok(blocked);
});
