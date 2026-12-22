import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as safetyService from "@/modules/safety/service";

export const GET = route(async () => {
  const session = await requireApiUser();
  const blocked = await safetyService.listBlockedUsers(session.userId);
  return ok(blocked);
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const blocked = await safetyService.blockUser(session.userId, body);
  return ok(blocked);
});
