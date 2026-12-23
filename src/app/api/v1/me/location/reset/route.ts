import { ok, parseJsonBody, requireApiUser, route } from "@/lib/api";
import * as discoveryService from "@/modules/discovery/service";
import * as rightsService from "@/modules/rights/service";

export const POST = route(async (request) => {
  const session = await requireApiUser();
  await parseJsonBody(request);
  const reset = await rightsService.resetLocation(session.userId);
  const [location, savedPlaces] = await Promise.all([
    discoveryService.getLocationView(session.userId),
    discoveryService.listSavedPlaces(session.userId),
  ]);
  return ok({
    reset: true,
    savedPlacesRemoved: reset.savedPlacesRemoved,
    location,
    savedPlaces,
  });
});
