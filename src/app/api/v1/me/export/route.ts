import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as rightsService from "@/modules/rights/service";

export const POST = route(async (request) => {
  const session = await requireApiUser();
  await parseJsonBody(request);
  const result = await rightsService.createExport(session.userId);
  const response = ok(result, { status: 201 });
  response.headers.set("Cache-Control", "no-store");
  return response;
});

export const GET = route(async () => {
  const session = await requireApiUser();
  const result = await rightsService.getLatestExport(session.userId);
  const response = ok(result);
  response.headers.set("Cache-Control", "no-store");
  return response;
});
