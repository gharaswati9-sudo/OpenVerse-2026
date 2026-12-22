import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import { AppError, NotFoundError } from "@/lib/errors";
import * as zonesService from "@/modules/zones/service";

export const GET = route<{ token: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { token } = await context.params;
  const preview = await zonesService.previewInvite(session.userId, token);
  if (!preview) throw new NotFoundError("Invite not found.");
  return ok(preview);
});

export const POST = route<{ token: string }>(async (request, context) => {
  const session = await requireApiUser();
  const { token } = await context.params;
  const body = (await parseJsonBody(request)) as { action?: unknown };
  if (body.action === "accept") {
    const result = await zonesService.acceptInvite(session.userId, token);
    return ok(result);
  }
  if (body.action === "decline") {
    await zonesService.declineInvite(session.userId, token);
    return ok({ declined: true });
  }
  throw new AppError("INVALID_INPUT", "Choose accept or decline.", 422);
});
