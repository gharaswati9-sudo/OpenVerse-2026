import { ok, requireApiUser, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { locationSearchQuerySchema } from "@/modules/discovery/schema";
import * as discoveryService from "@/modules/discovery/service";

export const GET = route(async (request) => {
  const session = await requireApiUser();
  const url = new URL(request.url);
  const parsed = locationSearchQuerySchema.safeParse({ q: url.searchParams.get("q") ?? "" });
  if (!parsed.success) {
    throw new AppError("INVALID_INPUT", "Type at least 2 characters to search.", 422, {
      q: ["Type at least 2 characters to search."],
    });
  }
  const results = await discoveryService.searchLocations(session.userId, parsed.data);
  return ok({ results });
});
