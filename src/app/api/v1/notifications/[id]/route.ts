import { ok, parseJsonBody, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const PATCH = route(async (request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  return ok(await communicationService.markNotification(session.userId, id, body));
});
