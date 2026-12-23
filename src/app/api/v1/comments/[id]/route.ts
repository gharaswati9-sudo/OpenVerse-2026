import { ok, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const DELETE = route(async (_request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  return ok(await communicationService.removeComment(session.userId, id));
});
