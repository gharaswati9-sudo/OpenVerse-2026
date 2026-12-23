import "server-only";
import { NotFoundError } from "@/lib/errors";
import { withTransaction } from "@/lib/db";
import { writeAudit } from "@/modules/shared/events";
import * as repository from "@/modules/moderation/repository";
import * as schemas from "@/modules/moderation/schema";
import type { UpdateCaseInput } from "@/modules/moderation/schema";
import type {
  AppealRecord,
  ModerationActionRecord,
  ModerationCaseRecord,
  ModerationTargetInfo,
  CaseQueueItem,
} from "@/modules/moderation/repository";
import {
  UUID_PATTERN,
  invalidInput,
  fieldError,
  parseCursor,
  nextCursorFor,
  requireModerator,
} from "./shared";

// ---------------------------------------------------------------------------
// Case queue and detail
// ---------------------------------------------------------------------------

export interface CaseListResult {
  items: CaseQueueItem[];
  nextCursor: string | null;
}

export async function listCases(actorId: string, rawQuery: unknown): Promise<CaseListResult> {
  await requireModerator(actorId);
  const parsed = schemas.caseListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listCases({
    status: parsed.data.status,
    priority: parsed.data.priority,
    targetType: parsed.data.targetType,
    q: parsed.data.q,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return { items: page, nextCursor: nextCursorFor(page, hasMore) };
}

export interface CaseDetailResult extends CaseQueueItem {
  target: ModerationTargetInfo;
  actions: ModerationActionRecord[];
  appeals: AppealRecord[];
}

export async function getCaseDetail(actorId: string, caseId: string): Promise<CaseDetailResult> {
  await requireModerator(actorId);
  if (!UUID_PATTERN.test(caseId)) throw new NotFoundError("Case not found.");
  const record = await repository.getCaseWithReport(caseId);
  if (!record) throw new NotFoundError("Case not found.");
  const [target, actions, appeals] = await Promise.all([
    repository.resolveModerationTarget(null, record.targetType, record.targetId),
    repository.listCaseActions(caseId),
    repository.listAppealsForCase(caseId),
  ]);
  return { ...record, target, actions, appeals };
}

export async function updateCase(
  actorId: string,
  caseId: string,
  rawInput: unknown,
): Promise<ModerationCaseRecord> {
  await requireModerator(actorId);
  if (!UUID_PATTERN.test(caseId)) throw new NotFoundError("Case not found.");
  const parsed = schemas.updateCaseSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpdateCaseInput = parsed.data;

  return withTransaction(async (client) => {
    const current = await repository.lockCase(client, caseId);
    if (!current) throw new NotFoundError("Case not found.");
    const closing = input.status === "resolved" || input.status === "dismissed";
    const note = input.resolutionNote ?? (closing ? current.resolutionNote : null);
    if (input.resolutionNote !== undefined && input.resolutionNote.length < 3) {
      throw fieldError("resolutionNote", "Use at least 3 characters for a resolution note.");
    }
    if (closing && (!note || note.length < 3)) {
      throw fieldError("resolutionNote", "Add a resolution note before closing this case.");
    }
    const updated = await repository.updateCaseRecord(client, caseId, {
      status: input.status,
      priority: input.priority ?? null,
      resolutionNote: input.resolutionNote ?? null,
    });
    if (!updated) throw new NotFoundError("Case not found.");
    if (current.reportId) {
      const reportStatus =
        input.status === "dismissed" ? "dismissed" : input.status === "open" ? "open" : "reviewed";
      await repository.setReportStatus(client, current.reportId, reportStatus);
    }
    await writeAudit(client, {
      actorUserId: actorId,
      action: "moderation.case_updated",
      entityType: "moderation_case",
      entityId: caseId,
      metadata: {
        fromStatus: current.status,
        toStatus: input.status,
        priority: input.priority ?? current.priority,
        resolutionNote: input.resolutionNote ?? null,
      },
    });
    return updated;
  });
}
