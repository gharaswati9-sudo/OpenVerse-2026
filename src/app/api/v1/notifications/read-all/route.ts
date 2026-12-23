import { ok, requireApiUser, route } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const POST = route(async () => {
  const session = await requireApiUser();
  return ok(await communicationService.markAllNotificationsRead(session.userId));
});
