import { ok, requireApiUser, route } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import * as zonesService from "@/modules/zones/service";
import * as safetyService from "@/modules/safety/service";

export const POST = route<{ slug: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const detail = await zonesService.getZoneBySlug(session.userId, slug);
  if (!detail) throw new NotFoundError("Zone not found.");
  const mutes = await safetyService.muteTarget(session.userId, {
    targetType: "zone",
    zoneId: detail.id,
  });
  return ok({ muted: true, mutes });
});

export const DELETE = route<{ slug: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const detail = await zonesService.getZoneBySlug(session.userId, slug);
  if (!detail) throw new NotFoundError("Zone not found.");
  const mutes = await safetyService.unmuteZone(session.userId, detail.id);
  return ok({ muted: false, mutes });
});
