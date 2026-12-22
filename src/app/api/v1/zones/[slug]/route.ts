import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import * as zonesService from "@/modules/zones/service";

export const GET = route<{ slug: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const detail = await zonesService.getZoneBySlug(session.userId, slug);
  if (!detail) throw new NotFoundError("Zone not found.");
  return ok(detail);
});

export const PATCH = route<{ slug: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const body = await parseJsonBody(request);
  const detail = await zonesService.updateZone(session.userId, slug, body);
  return ok(detail);
});

export const DELETE = route<{ slug: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const body = await parseJsonBody(request);
  await zonesService.deleteZone(session.userId, slug, body);
  return ok({ deleted: true });
});
