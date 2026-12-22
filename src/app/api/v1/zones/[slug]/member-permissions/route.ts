import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as zonesService from "@/modules/zones/service";

export const PATCH = route<{ slug: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const body = await parseJsonBody(request);
  const permissions = await zonesService.updateMemberPermissions(session.userId, slug, body);
  return ok(permissions);
});
