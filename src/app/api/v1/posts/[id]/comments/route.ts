import { ok, parseJsonBody, requireApiUser, route, type RouteContext } from "@/lib/api";
import * as communicationService from "@/modules/communication/service";

export const GET = route(async (request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const url = new URL(request.url);
  const result = await communicationService.listComments(
    session.userId,
    id,
    Object.fromEntries(url.searchParams),
  );
  return ok(result.items, { nextCursor: result.nextCursor });
});

export const POST = route(async (request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const body = await parseJsonBody(request);
  const comment = await communicationService.createComment(session.userId, id, body);
  return ok(comment, { status: 201 });
});
