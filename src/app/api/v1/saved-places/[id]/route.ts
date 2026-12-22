import { ok, requireApiUser, route } from "@/lib/api";
import * as discoveryService from "@/modules/discovery/service";

export const DELETE = route<{ id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const places = await discoveryService.removeSavedPlace(session.userId, id);
  return ok(places);
});
