import "server-only";
import { withTransaction } from "@/lib/db";
import { encodeCursor } from "@/lib/cursor";
import { AppError, NotFoundError } from "@/lib/errors";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { getCloudName } from "@/lib/storage";
import { writeAudit } from "@/modules/shared/events";
import {
  canManageQuestRole,
  containsUnsafeInstruction,
  isProblemStatusTransitionAllowed,
  type ProblemStatus,
} from "@/modules/quests/policy";
import * as repository from "@/modules/quests/repository";
import {
  createProblemSchema,
  problemCommentSchema,
  problemStatusSchema,
} from "@/modules/quests/schema";
import {
  UUID_PATTERN,
  invalidInput,
  enforceRateLimit,
  toIso,
  assertSafeContent,
  parseListQuery,
} from "./shared";
import type { ProblemCommentView, ProblemHistoryView, AssetView, ProblemListResult } from "./types";
import { toAssetViews, toProblemView } from "./mappers";

// ---------------------------------------------------------------------------
// Problems (3.1)
// ---------------------------------------------------------------------------

export async function listProblems(
  viewerId: string,
  rawQuery?: unknown,
): Promise<ProblemListResult> {
  const { cursor, limit } = parseListQuery(rawQuery);
  const rows = await repository.listProblems(viewerId, cursor, limit + 1);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const ids = page.map((row) => row.id);
  const [comments, history, assetLinks] = await Promise.all([
    repository.listProblemComments(ids),
    repository.listProblemHistory(ids),
    repository.listProblemAssets(ids),
  ]);
  const cloudName = getCloudName();
  const assetsByProblem = new Map<string, AssetView[]>();
  for (const link of assetLinks) {
    const list = assetsByProblem.get(link.parent_id) ?? [];
    list.push(...toAssetViews([link], cloudName));
    assetsByProblem.set(link.parent_id, list);
  }
  const commentsByProblem = new Map<string, ProblemCommentView[]>();
  for (const comment of comments) {
    const list = commentsByProblem.get(comment.problem_id) ?? [];
    list.push({
      id: comment.id,
      authorId: comment.author_id,
      authorName: comment.author_name ?? comment.author_username ?? "Zonbify member",
      body: comment.body,
      createdAt: toIso(comment.created_at) ?? "",
    });
    commentsByProblem.set(comment.problem_id, list);
  }
  const historyByProblem = new Map<string, ProblemHistoryView[]>();
  for (const entry of history) {
    const list = historyByProblem.get(entry.problem_id) ?? [];
    list.push({
      id: entry.id,
      fromStatus: entry.from_status,
      toStatus: entry.to_status,
      reason: entry.reason,
      actorName: entry.actor_name,
      createdAt: toIso(entry.created_at) ?? "",
    });
    historyByProblem.set(entry.problem_id, list);
  }
  const last = page[page.length - 1];
  return {
    items: page.map((row) =>
      toProblemView(
        row,
        viewerId,
        commentsByProblem.get(row.id) ?? [],
        historyByProblem.get(row.id) ?? [],
        assetsByProblem.get(row.id) ?? [],
      ),
    ),
    nextCursor:
      hasMore && last ? encodeCursor({ c: toIso(last.created_at) ?? "", id: last.id }) : null,
  };
}

export async function createProblem(userId: string, rawInput: unknown) {
  const parsed = createProblemSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  assertSafeContent({
    title: input.title,
    context: input.context,
    desiredOutcome: input.desiredOutcome,
    safetyConsiderations: input.safetyConsiderations,
  });
  if (containsUnsafeInstruction([input.title, input.context, input.desiredOutcome].join(" "))) {
    throw new AppError(
      "UNSAFE_PROBLEM",
      "This proposal contains unsafe or prohibited instructions. Revise it before posting.",
      422,
    );
  }
  await enforceRateLimit(`problem:create:${userId}`, RATE_LIMIT_POLICIES.problemCreate);
  return withTransaction(async (client) => {
    const role = await repository.findMemberRole(client, input.zoneId, userId);
    if (!role) throw new NotFoundError("Zone not found.");
    const problem = await repository.createProblem(client, { ...input, userId });
    await writeAudit(client, {
      actorUserId: userId,
      action: "problem.created",
      entityType: "problem",
      entityId: problem.id,
      metadata: { zoneId: input.zoneId },
    });
    return problem;
  });
}

export async function addProblemComment(userId: string, problemId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(problemId)) throw new NotFoundError("Problem not found.");
  const parsed = problemCommentSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  assertSafeContent({ body: parsed.data.body });
  await enforceRateLimit(`problem:comment:${userId}`, RATE_LIMIT_POLICIES.problemComment);
  return withTransaction(async (client) => {
    const problem = await repository.findProblemById(client, problemId);
    if (!problem) throw new NotFoundError("Problem not found.");
    const role = await repository.findMemberRole(client, problem.zone_id, userId);
    if (!role) throw new NotFoundError("Problem not found.");
    const comment = await repository.addProblemComment(client, {
      problemId,
      authorId: userId,
      body: parsed.data.body,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "problem.commented",
      entityType: "problem",
      entityId: problemId,
    });
    return comment;
  });
}

export async function supportProblem(userId: string, problemId: string) {
  if (!UUID_PATTERN.test(problemId)) throw new NotFoundError("Problem not found.");
  await enforceRateLimit(`problem:support:${userId}`, RATE_LIMIT_POLICIES.problemSupport);
  return withTransaction(async (client) => {
    const problem = await repository.findProblemById(client, problemId);
    if (!problem) throw new NotFoundError("Problem not found.");
    const role = await repository.findMemberRole(client, problem.zone_id, userId);
    if (!role) throw new NotFoundError("Problem not found.");
    const inserted = await client.query(
      `INSERT INTO problem_supports (problem_id, user_id)
       VALUES ($1,$2)
       ON CONFLICT (problem_id, user_id) DO NOTHING`,
      [problemId, userId],
    );
    if (!inserted.rowCount) return { status: "supported" };
    await writeAudit(client, {
      actorUserId: userId,
      action: "problem.supported",
      entityType: "problem",
      entityId: problemId,
    });
    return { status: "supported" };
  });
}

export async function transitionProblem(userId: string, problemId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(problemId)) throw new NotFoundError("Problem not found.");
  const parsed = problemStatusSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  assertSafeContent({ reason: parsed.data.reason });
  await enforceRateLimit(`problem:status:${userId}`, RATE_LIMIT_POLICIES.problemStatus);
  return withTransaction(async (client) => {
    const problem = await repository.findProblemForUpdate(client, problemId);
    if (!problem) throw new NotFoundError("Problem not found.");
    const role = await repository.findMemberRole(client, problem.zone_id, userId);
    if (!canManageQuestRole(role)) throw new NotFoundError("Problem not found.");
    const from = problem.status as ProblemStatus;
    const to = parsed.data.status;
    if (to === "converted") {
      throw new AppError(
        "USE_QUEST_CONVERSION",
        "Convert a problem through the quest form so a linked quest draft is created.",
        409,
      );
    }
    if (!isProblemStatusTransitionAllowed(from, to)) {
      throw new AppError("INVALID_TRANSITION", "That problem status change is not allowed.", 409);
    }
    await repository.setProblemStatus(client, problemId, to);
    await repository.insertProblemHistory(client, {
      problemId,
      actorId: userId,
      fromStatus: from,
      toStatus: to,
      reason: parsed.data.reason,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "problem.status_changed",
      entityType: "problem",
      entityId: problemId,
      metadata: { from, to, reason: parsed.data.reason },
    });
    return { id: problemId, status: to };
  });
}
