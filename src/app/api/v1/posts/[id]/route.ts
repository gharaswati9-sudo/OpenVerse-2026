import { ok, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const GET = route(async (request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const url = new URL(request.url);
  const detail = await communicationService.getPostDetail(
    session.userId,
    id,
    Object.fromEntries(url.searchParams),
  );
  return ok(detail, { nextCursor: detail.commentsNextCursor });
});

export const DELETE = route(async (_request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  return ok(await communicationService.removePost(session.userId, id));
});
