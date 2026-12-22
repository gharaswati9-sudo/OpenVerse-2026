import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as zonesService from "@/modules/zones/service";

export const GET = route<{ slug: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const invites = await zonesService.listInvites(session.userId, slug);
  return ok(invites);
});

export const POST = route<{ slug: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const body = await parseJsonBody(request);
  const created = await zonesService.createInvite(session.userId, slug, body);
  return ok(created, { status: 201 });
});
