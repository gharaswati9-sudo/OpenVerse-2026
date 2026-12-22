import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as discoveryService from "@/modules/discovery/service";

export const GET = route(async () => {
  const session = await requireApiUser();
  const places = await discoveryService.listSavedPlaces(session.userId);
  return ok(places);
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const places = await discoveryService.addSavedPlace(session.userId, body);
  return ok(places, { status: 201 });
});
