import { ok, requireApiUser, route } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const GET = route(async (request) => {
  const session = await requireApiUser();
  const url = new URL(request.url);
  const result = await communicationService.listFeed(
    session.userId,
    Object.fromEntries(url.searchParams),
  );
  return ok(result.items, { nextCursor: result.nextCursor });
});
