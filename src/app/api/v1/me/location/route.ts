import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as discoveryService from "@/modules/discovery/service";

export const GET = route(async () => {
  const session = await requireApiUser();
  const [location, savedPlaces] = await Promise.all([
    discoveryService.getLocationView(session.userId),
    discoveryService.listSavedPlaces(session.userId),
  ]);
  return ok({ location, savedPlaces });
});

export const POST = route(async (request) => {
  const session = await requireApiUser();
  const body = await parseJsonBody(request);
  const location = await discoveryService.updateLocation(session.userId, body);
  const savedPlaces = await discoveryService.listSavedPlaces(session.userId);
  return ok({ location, savedPlaces });
});
