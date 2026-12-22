import { ok, requireApiUser, route } from "@/lib/api";
import * as zonesService from "@/modules/zones/service";

export const POST = route<{ slug: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  await zonesService.leaveZone(session.userId, slug);
  return ok({ left: true });
});
