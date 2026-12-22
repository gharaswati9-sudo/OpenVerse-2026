import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as safetyService from "@/modules/safety/service";

export const GET = route(async () => {
  const session = await requireApiUser();
  const mutes = await safetyService.listMutes(session.userId);
  return ok(mutes);
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const mutes = await safetyService.muteTarget(session.userId, body);
  return ok(mutes, { status: 201 });
});
