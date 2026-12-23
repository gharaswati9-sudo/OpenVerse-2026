import { ok, parseJsonBody, requireApiUser, route, type RouteContext } from "@/lib/api";
import { submitEvidenceSchema } from "@/modules/quests/schema";
import * as questsService from "@/modules/quests/service";

export const POST = route(async (request, context: RouteContext<{ id: string }>) => {
  const session = await requireApiUser();
  const { id } = await context.params;
  const raw = await parseJsonBody(request);
  const body = submitEvidenceSchema.parse({
    ...(typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {}),
    questInstanceId: id,
  });
  return ok(await questsService.submitEvidence(session.userId, body), { status: 201 });
});
