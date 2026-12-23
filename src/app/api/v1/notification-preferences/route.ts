import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const GET = route(async () => {
  const session = await requireApiUser();
  return ok(await communicationService.getNotificationPreferences(session.userId));
});

export const PUT = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  return ok(await communicationService.updateNotificationPreferences(session.userId, body));
});
