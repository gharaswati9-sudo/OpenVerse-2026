import { ok, parseJsonBody, parseQuery, requireApiUser, route } from "@/lib/api";
import * as zonesService from "@/modules/zones/service";
import { zoneListQuerySchema } from "@/modules/zones/schema";

export const GET = route(async (request) => {
  const session = await requireApiUser();
  const url = new URL(request.url);
  const mine = url.searchParams.get("mine");
  const cursor = url.searchParams.get("cursor");
  if (mine === "1" || mine === "true") {
    const result = await zonesService.listMyZones(session.userId, cursor, 12);
    return ok(result.items, { nextCursor: result.nextCursor });
  }
  const query = parseQuery(zoneListQuerySchema, url.searchParams);
  const result = await zonesService.listPublicZones(session.userId, query);
  return ok(result.items, { nextCursor: result.nextCursor });
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const detail = await zonesService.createZone(session.userId, body);
  return ok(detail, { status: 201 });
});
