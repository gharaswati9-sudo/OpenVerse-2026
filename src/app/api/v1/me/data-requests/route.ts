import { ok, requireApiUser, route } from "@/lib/api";
import * as rightsService from "@/modules/rights/service";

export const GET = route(async () => {
  const session = await requireApiUser();
  const requests = await rightsService.listDataRequests(session.userId);
  const response = ok(requests);
  response.headers.set("Cache-Control", "no-store");
  return response;
});
