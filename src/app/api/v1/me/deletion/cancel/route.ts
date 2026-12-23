import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as rightsService from "@/modules/rights/service";

export const POST = route(async (request) => {
  const session = await requireApiUser();
  await parseJsonBody(request);
  const result = await rightsService.cancelDeletion(session.userId);
  return ok(result);
});
