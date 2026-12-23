import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as rightsService from "@/modules/rights/service";

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const result = await rightsService.confirmDeletion(session.userId, body);
  return ok(result);
});
