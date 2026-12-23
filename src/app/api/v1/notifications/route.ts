import { ok, requireApiUser, route } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const GET = route(async (request) => {
  const session = await requireApiUser();
  const url = new URL(request.url);
  const result = await communicationService.listNotifications(
    session.userId,
    Object.fromEntries(url.searchParams),
  );
  return ok(
    { items: result.items, unreadCount: result.unreadCount },
    { nextCursor: result.nextCursor },
  );
});
