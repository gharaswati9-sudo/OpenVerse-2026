import { ok, parseJsonBody, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const GET = route(async (request, context: RouteContext<{ slug: string }>) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const url = new URL(request.url);
  const result = await communicationService.listZonePosts(
    session.userId,
    slug,
    Object.fromEntries(url.searchParams),
  );
  return ok(result.items, { nextCursor: result.nextCursor });
});

export const POST = route(async (request, context: RouteContext<{ slug: string }>) => {
  const session = await requireApiUser();
  const { slug } = await context.params;
  const body = await parseJsonBody(request);
  const post = await communicationService.createZonePost(session.userId, slug, body);
  return ok(post, { status: 201 });
});
