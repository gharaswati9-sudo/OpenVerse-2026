import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as safetyService from "@/modules/safety/service";

export const GET = route(async () => {
  const session = await requireApiUser();
  const reports = await safetyService.listOwnReports(session.userId);
  return ok(reports);
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const report = await safetyService.submitReport(session.userId, body);
  return ok(report, { status: 201 });
});
