import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as zonesService from "@/modules/zones/service";

export const POST = route<{ slug: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const body = await parseJsonBody(request);
  await zonesService.transferOwnership(session.userId, slug, body);
  return ok({ transferred: true });
});
