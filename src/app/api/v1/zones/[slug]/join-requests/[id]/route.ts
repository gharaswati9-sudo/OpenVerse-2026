import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import * as zonesService from "@/modules/zones/service";
import { joinRequestDecisionSchema } from "@/modules/zones/schema";

export const PATCH = route<{ slug: string; id: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { slug, id } = await context.params;
  const body = joinRequestDecisionSchema.safeParse(await parseJsonBody(request));
  if (!body.success) throw new AppError("INVALID_INPUT", "Choose approve or decline.", 422);
  const result = await zonesService.decideJoinRequest(session.userId, slug, id, body.data);
  return ok(result);
});

export const DELETE = route<{ slug: string; id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { slug, id } = await context.params;
  await zonesService.cancelMyJoinRequest(session.userId, slug, id);
  return ok({ cancelled: true });
});
