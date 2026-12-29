import { ok, requireApiUser, route } from "@/lib/api";
import * as activitiesService from "@/modules/activities/service";

export const POST = route<{ id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const result = await activitiesService.rsvpActivity(session.userId, id);
  return ok(result);
});

export const PUT = route<{ id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  return ok(await activitiesService.respondToActivity(session.userId, id, "decline"));
});

export const DELETE = route<{ id: string }>(async (_request, context) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const result = await activitiesService.cancelRsvp(session.userId, id);
  return ok(result);
});
