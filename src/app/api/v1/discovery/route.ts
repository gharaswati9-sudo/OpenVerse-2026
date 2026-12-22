import { ok, parseQuery, requireApiUser, route } from "@/lib/api";
import { discoveryQuerySchema } from "@/modules/discovery/schema";
import * as discoveryService from "@/modules/discovery/service";

export const GET = route(async (request) => {
  const session = await requireApiUser();
  const url = new URL(request.url);
  const query = parseQuery(discoveryQuerySchema, url.searchParams);
  const result = await discoveryService.discover(session.userId, query);
  return ok(result);
});
