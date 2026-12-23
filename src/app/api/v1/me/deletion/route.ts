import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as rightsService from "@/modules/rights/service";

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const result = await rightsService.requestDeletion(session.userId, body);
  return ok(result, { status: 201 });
});

export const DELETE = route(async () => {
  const session = await requireApiUser();
  const result = await rightsService.cancelDeletion(session.userId);
  return ok(result);
});
