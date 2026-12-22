import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as zonesService from "@/modules/zones/service";

export const PATCH = route<{ slug: string; userId: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { slug, userId } = await context.params;
  const body = await parseJsonBody(request);
  await zonesService.changeMemberRole(session.userId, slug, userId, body);
  return ok({ updated: true });
});

export const DELETE = route<{ slug: string; userId: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { slug, userId } = await context.params;
  await zonesService.removeMember(session.userId, slug, userId);
  return ok({ removed: true });
});
