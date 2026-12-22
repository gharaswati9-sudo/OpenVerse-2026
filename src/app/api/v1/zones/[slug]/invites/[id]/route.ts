import { ok, requireApiUser, route } from "@/lib/api";
import * as zonesService from "@/modules/zones/service";

export const DELETE = route<{ slug: string; id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { slug, id } = await context.params;
  await zonesService.revokeInvite(session.userId, slug, id);
  return ok({ revoked: true });
});
