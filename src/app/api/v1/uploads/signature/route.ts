import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as uploadsService from "@/modules/uploads/service";

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const signed = await uploadsService.requestUploadSignature(session.userId, body);
  return ok(signed);
});
