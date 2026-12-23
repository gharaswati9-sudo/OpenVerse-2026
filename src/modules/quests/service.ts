import "server-only";
import { query, withTransaction } from "@/lib/db";
import { cursorIsoDate, cursorUuid, decodeCursor, encodeCursor } from "@/lib/cursor";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { screenContentFields } from "@/modules/safety/content-policy";
import { getCloudName } from "@/lib/storage";
import { buildAssetDeliveryUrl } from "@/lib/storage/urls";
import { enqueueOutbox, writeAudit } from "@/modules/shared/events";
import {
  PROBLEM_STATUS_LABELS,
  QUEST_STATUS_LABELS,
  canManageQuestRole,
  compareRankableSubmissions,
  containsUnsafeInstruction,
  finalizationExplanation,
  isFinalizationReady,
  isProblemConvertible,
  isProblemStatusTransitionAllowed,
  isQuestAmendmentAllowed,
  isQuestJoinable,
  isSubmissionAuthorEditAllowed,
  isSubmissionOpen,
  isSubmissionReviewAllowed,
  isVotingOpen,
  questBadgeIdempotencyKey,
  questTransitionAllowed,
  questTransitionsFrom,
  questXpIdempotencyKey,
  rankSubmissionsForMode,
  type ProblemStatus,
  type QuestStatus,
  type SubmissionStatus,
  type VoteMode,
} from "@/modules/quests/policy";
import * as repository from "@/modules/quests/repository";
import type {
  AmendmentRow,
  BadgeAwardRow,
  ListCursor,
  NoticeRow,
  PortfolioRow,
  ProblemRow,
  QuestDetailRow,
  QuestResultRow,
  QuestRow,
  SubmissionRow,
  TeamInvitationRow,
  TeamMemberRow,
  TeamRow,
  XpRow,
} from "@/modules/quests/repository";
import {
  adjustResultSchema,
  amendQuestSchema,
  castVoteSchema,
  createProblemSchema,
  createQuestSchema,
  createTeamSchema,
  joinQuestSchema,
  problemCommentSchema,
  problemStatusSchema,
  questListQuerySchema,
  reviewSubmissionSchema,
  submitEvidenceSchema,
  teamActionSchema,
  teamInvitationActionSchema,
  teamInvitationSchema,
  teamTransferSchema,
  transitionQuestSchema,
} from "@/modules/quests/schema";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// Shared helpers and view types
// ---------------------------------------------------------------------------

function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[]> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Check the highlighted fields.",
    422,
    error.flatten().fieldErrors,
  );
}

async function enforceRateLimit(key: string, policy: { limit: number; windowSeconds: number }) {
  const result = await consumeRateLimit(key, policy.limit, policy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function assertSafeContent(fields: Record<string, string | string[] | null | undefined>) {
  const failure = screenContentFields(fields);
  if (failure) {
    throw new AppError("PROHIBITED_CONTENT", failure.message, 422, {
      [failure.field]: [failure.message],
    });
  }
}

function parseListQuery(rawQuery?: unknown): { cursor: ListCursor | null; limit: number } {
  const parsed = questListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const decoded = decodeCursor(parsed.data.cursor);
  const createdAt = decoded ? cursorIsoDate(decoded.c) : null;
  const id = decoded ? cursorUuid(decoded.id) : null;
  return {
    cursor: createdAt && id ? { createdAt, id } : null,
    limit: parsed.data.limit,
  };
}

export interface ProblemCommentView {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ProblemHistoryView {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  reason: string;
  actorName: string | null;
  createdAt: string;
}

export interface AssetView {
  assetId: string;
  url: string;
}

export interface ProblemView {
  id: string;
  zoneId: string;
  zoneName: string;
  zoneSlug: string;
  createdBy: string;
  title: string;
  context: string;
  category: string;
  desiredOutcome: string;
  safetyConsiderations: string | null;
  areaLabel: string | null;
  status: string;
  statusLabel: string;
  createdAt: string;
  isAuthor: boolean;
  viewerRole: string | null;
  viewerCanManage: boolean;
  viewerSupported: boolean;
  supportCount: number;
  commentCount: number;
  comments: ProblemCommentView[];
  history: ProblemHistoryView[];
  attachments: AssetView[];
}

export interface ProblemListResult {
  items: ProblemView[];
  nextCursor: string | null;
}

export interface QuestSummary {
  id: string;
  zoneId: string;
  zoneName: string;
  zoneSlug: string;
  createdBy: string;
  title: string;
  goal: string;
  brief: string;
  category: string;
  difficulty: string;
  format: string;
  mode: string;
  questType: string;
  status: string;
  statusLabel: string;
  capacity: number | null;
  submissionDeadline: string;
  votingDeadline: string;
  rewards: string;
  createdAt: string;
  participantCount: number;
  submissionCount: number;
  viewerRole: string | null;
  viewerJoined: boolean;
  viewerCanManage: boolean;
}

export interface QuestListResult {
  items: QuestSummary[];
  nextCursor: string | null;
}

export interface QuestDetail extends QuestSummary {
  viewerIsAdmin: boolean;
  rules: string;
  eligibility: string | null;
  requiredSkills: string[];
  deliverables: string;
  evidenceCriteria: string;
  safetyGuidance: string;
  reviewDeadline: string | null;
  startAt: string | null;
  endAt: string | null;
  voteMode: string;
  tieBreak: string;
  publishedAt: string | null;
  finalizedAt: string | null;
  cancelledReason: string | null;
  viewerVotedSubmissionId: string | null;
  transitions: QuestStatus[];
  isJoinable: boolean;
  isSubmitOpen: boolean;
  isVotingOpen: boolean;
  isFinalizeReady: boolean;
  amendmentAllowed: boolean;
  participants: Array<{ userId: string; username: string | null; displayName: string | null }>;
  teams: TeamView[];
  invitations: TeamInvitationView[];
  submissions: SubmissionView[];
  notices: NoticeView[];
  amendments: AmendmentView[];
  result: QuestResultView | null;
  viewerXp: XpView[];
  viewerBadges: BadgeView[];
  viewerPortfolio: PortfolioView[];
}

export interface TeamMemberView {
  userId: string;
  username: string | null;
  displayName: string | null;
  role: string;
}

export interface TeamView {
  id: string;
  name: string;
  purpose: string | null;
  leaderId: string;
  leaderName: string | null;
  skillsSought: string[];
  status: string;
  capacity: number | null;
  memberCount: number;
  viewerMember: boolean;
  members: TeamMemberView[];
}

export interface TeamInvitationView {
  id: string;
  teamId: string;
  teamName: string;
  createdAt: string;
}

export interface SubmissionView {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string | null;
  isOwn: boolean;
  teamId: string | null;
  title: string;
  textContent: string | null;
  projectUrl: string | null;
  evidence: string[];
  contribution: string | null;
  status: string;
  submittedAt: string | null;
  createdAt: string;
  voteCount: number | null;
  viewerVoted: boolean;
  latestReviewReason: string | null;
  attachments: AssetView[];
}

export interface NoticeView {
  id: string;
  noticeType: string;
  message: string;
  actorName: string | null;
  createdAt: string;
}

export interface AmendmentView {
  id: string;
  version: number;
  changes: Record<string, unknown>;
  reason: string;
  actorName: string | null;
  createdAt: string;
}

export interface ResultAdjustmentView {
  id: string;
  actorName: string | null;
  actorUsername: string | null;
  reason: string;
  changes: Record<string, unknown>;
  createdAt: string;
}

export interface QuestResultView {
  ranking: QuestResultRow["ranking"];
  outcome: string;
  explanation: string;
  rewardAllocation: Record<string, unknown>;
  createdAt: string;
  adjustments: ResultAdjustmentView[];
}

export interface XpView {
  id: string;
  amount: number;
  reason: string;
  sourceType: string;
  sourceId: string | null;
  createdAt: string;
}

export interface BadgeView {
  key: string;
  name: string;
  description: string;
  awardedAt: string;
}

export interface PortfolioView {
  id: string;
  title: string;
  individualContribution: string;
  createdAt: string;
}

export interface GrowthSummary {
  xpTotal: number;
  xp: XpView[];
  badges: BadgeView[];
  portfolio: PortfolioView[];
}

export interface ZoneOption {
  id: string;
  name: string;
  role: string | null;
}

function toAssetViews(
  rows: Array<{ asset_id: string; provider_public_id: string }>,
  cloudName: string | null,
): AssetView[] {
  if (!cloudName) return [];
  return rows.map((row) => ({
    assetId: row.asset_id,
    url: buildAssetDeliveryUrl(cloudName, row.provider_public_id, 1200, 800),
  }));
}

function toProblemView(
  row: ProblemRow,
  viewerId: string,
  comments: ProblemCommentView[],
  history: ProblemHistoryView[],
  attachments: AssetView[],
): ProblemView {
  return {
    id: row.id,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    createdBy: row.created_by,
    title: row.title,
    context: row.context,
    category: row.category,
    desiredOutcome: row.desired_outcome,
    safetyConsiderations: row.safety_considerations,
    areaLabel: row.area_label,
    status: row.status,
    statusLabel: PROBLEM_STATUS_LABELS[row.status as ProblemStatus] ?? row.status,
    createdAt: toIso(row.created_at) ?? "",
    isAuthor: row.created_by === viewerId,
    viewerRole: row.viewer_role,
    viewerCanManage: canManageQuestRole(row.viewer_role),
    viewerSupported: row.viewer_supported === true,
    supportCount: Number(row.support_count ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    comments,
    history,
    attachments,
  };
}

function toQuestSummary(row: QuestRow): QuestSummary {
  return {
    id: row.id,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    createdBy: row.created_by,
    title: row.title,
    goal: row.goal,
    brief: row.brief,
    category: row.category,
    difficulty: row.difficulty,
    format: row.format,
    mode: row.mode,
    questType: row.quest_type,
    status: row.status,
    statusLabel: QUEST_STATUS_LABELS[row.status as QuestStatus] ?? row.status,
    capacity: row.capacity === null ? null : Number(row.capacity),
    submissionDeadline: toIso(row.submission_deadline) ?? "",
    votingDeadline: toIso(row.voting_deadline) ?? "",
    rewards: row.rewards,
    createdAt: toIso(row.created_at) ?? "",
    participantCount: Number(row.participant_count ?? 0),
    submissionCount: Number(row.submission_count ?? 0),
    viewerRole: row.viewer_role,
    viewerJoined: row.viewer_joined === true,
    viewerCanManage: canManageQuestRole(row.viewer_role),
  };
}

function toNoticeView(row: NoticeRow): NoticeView {
  return {
    id: row.id,
    noticeType: row.notice_type,
    message: row.message,
    actorName: row.actor_name,
    createdAt: toIso(row.created_at) ?? "",
  };
}

function toAmendmentView(row: AmendmentRow): AmendmentView {
  return {
    id: row.id,
    version: row.version,
    changes: row.changes ?? {},
    reason: row.reason,
    actorName: row.actor_name,
    createdAt: toIso(row.created_at) ?? "",
  };
}

function toXpView(row: XpRow): XpView {
  return {
    id: row.id,
    amount: Number(row.amount),
    reason: row.reason,
    sourceType: row.source_type,
    sourceId: row.source_id,
    createdAt: toIso(row.created_at) ?? "",
  };
}

function toBadgeView(row: BadgeAwardRow): BadgeView {
  return {
    key: row.key,
    name: row.name,
    description: row.description,
    awardedAt: toIso(row.awarded_at) ?? "",
  };
}

function toPortfolioView(row: PortfolioRow): PortfolioView {
  return {
    id: row.id,
    title: row.title,
    individualContribution: row.individual_contribution,
    createdAt: toIso(row.created_at) ?? "",
  };
}

function toResultView(
  row: QuestResultRow,
  adjustments: ResultAdjustmentView[] = [],
): QuestResultView {
  return {
    ranking: Array.isArray(row.ranking) ? row.ranking : [],
    outcome: row.outcome,
    explanation: row.explanation,
    rewardAllocation: row.reward_allocation ?? {},
    createdAt: toIso(row.created_at) ?? "",
    adjustments,
  };
}

function toAdjustmentView(row: repository.ResultAdjustmentRow): ResultAdjustmentView {
  return {
    id: row.id,
    actorName: row.actor_name,
    actorUsername: row.actor_username,
    reason: row.reason,
    changes: row.changes ?? {},
    createdAt: toIso(row.created_at) ?? "",
  };
}

function toSubmissionView(
  row: SubmissionRow,
  viewerId: string,
  attachments: AssetView[],
): SubmissionView {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name ?? row.author_username ?? "Zonbify member",
    authorUsername: row.author_username,
    isOwn: row.author_id === viewerId,
    teamId: row.team_id,
    title: row.title,
    textContent: row.text_content,
    projectUrl: row.project_url,
    evidence: Array.isArray(row.evidence) ? row.evidence : [],
    contribution: row.contribution,
    status: row.status,
    submittedAt: toIso(row.submitted_at),
    createdAt: toIso(row.created_at) ?? "",
    voteCount:
      row.vote_count === null || row.vote_count === undefined ? null : Number(row.vote_count),
    viewerVoted: row.viewer_voted === true,
    latestReviewReason: row.latest_review_reason,
    attachments,
  };
}

// ---------------------------------------------------------------------------
// Zone options
// ---------------------------------------------------------------------------

export async function listZoneOptions(viewerId: string): Promise<ZoneOption[]> {
  const result = await query<ZoneOption>(
    `SELECT z.id, z.name, zm.role
     FROM zones z
     JOIN zone_members zm ON zm.zone_id = z.id
     WHERE zm.user_id = $1
       AND z.deleted_at IS NULL
       AND z.archived_at IS NULL
     ORDER BY z.name`,
    [viewerId],
  );
  return result.rows;
}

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
    await client.query(
      `INSERT INTO problem_supports (problem_id, user_id)
       VALUES ($1,$2)
       ON CONFLICT (problem_id, user_id) DO NOTHING`,
      [problemId, userId],
    );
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

// ---------------------------------------------------------------------------
// Quests (3.2)
// ---------------------------------------------------------------------------

export async function listQuests(viewerId: string, rawQuery?: unknown): Promise<QuestListResult> {
  const { cursor, limit } = parseListQuery(rawQuery);
  const rows = await repository.listQuests(viewerId, cursor, limit + 1);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(toQuestSummary),
    nextCursor:
      hasMore && last ? encodeCursor({ c: toIso(last.created_at) ?? "", id: last.id }) : null,
  };
}

export async function createQuest(userId: string, rawInput: unknown) {
  const parsed = createQuestSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  assertSafeContent({
    title: input.title,
    goal: input.goal,
    brief: input.brief,
    rules: input.rules,
    eligibility: input.eligibility,
    deliverables: input.deliverables,
    evidenceCriteria: input.evidenceCriteria,
    safetyGuidance: input.safetyGuidance,
    rewards: input.rewards,
  });
  await enforceRateLimit(`quest:create:${userId}`, RATE_LIMIT_POLICIES.questCreate);
  return withTransaction(async (client) => {
    const role = await repository.findMemberRole(client, input.zoneId, userId);
    if (!canManageQuestRole(role)) throw new NotFoundError("Zone not found.");
    let problem: {
      id: string;
      zone_id: string;
      status: string;
      title: string;
    } | null = null;
    if (input.problemId) {
      problem = await repository.findProblemForUpdate(client, input.problemId);
      if (!problem || problem.zone_id !== input.zoneId) {
        throw new NotFoundError("Problem not found.");
      }
      if (!isProblemConvertible(problem.status as ProblemStatus)) {
        throw new AppError(
          "NOT_CONVERTIBLE",
          "This problem cannot be converted in its current status.",
          409,
        );
      }
    }
    const quest = await repository.createQuest(client, { ...input, userId });
    if (problem) {
      await repository.linkProblemToQuest(client, {
        problemId: problem.id,
        questInstanceId: quest.id,
        linkedBy: userId,
      });
      await repository.setProblemStatus(client, problem.id, "converted");
      await repository.insertProblemHistory(client, {
        problemId: problem.id,
        actorId: userId,
        fromStatus: problem.status,
        toStatus: "converted",
        reason: `Converted to quest: ${quest.title}`,
      });
    }
    await writeAudit(client, {
      actorUserId: userId,
      action: "quest.created",
      entityType: "quest_instance",
      entityId: quest.id,
      metadata: { zoneId: input.zoneId, problemId: input.problemId ?? null },
    });
    await enqueueOutbox(client, "quest.created", {
      questInstanceId: quest.id,
      zoneId: input.zoneId,
    });
    return quest;
  });
}

export async function transitionQuest(userId: string, questId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(questId)) throw new NotFoundError("Quest not found.");
  const parsed = transitionQuestSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  if (input.reason) assertSafeContent({ reason: input.reason });
  await enforceRateLimit(`quest:transition:${userId}`, RATE_LIMIT_POLICIES.questTransition);
  return withTransaction(async (client) => {
    const quest = await repository.lockQuest(client, questId);
    if (!quest) throw new NotFoundError("Quest not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!canManageQuestRole(role)) throw new NotFoundError("Quest not found.");
    const from = quest.status as QuestStatus;
    const to = input.status;
    if (to === "finalized") {
      throw new AppError(
        "USE_FINALIZE",
        "Finalize a quest with the finalization action so results and XP are written transactionally.",
        409,
      );
    }
    if (!questTransitionAllowed(from, to)) {
      throw new AppError("INVALID_TRANSITION", "That quest lifecycle change is not allowed.", 409);
    }
    if (to === "cancelled" && (!input.reason || input.reason.trim().length < 3)) {
      throw new AppError("REASON_REQUIRED", "Add a cancellation reason.", 422);
    }
    await client.query(
      `UPDATE quest_instances
       SET status = $2,
           published_at = CASE WHEN $2 IN ('published','open') THEN COALESCE(published_at, now()) ELSE published_at END,
           cancelled_at = CASE WHEN $2 = 'cancelled' THEN now() ELSE cancelled_at END,
           cancelled_reason = CASE WHEN $2 = 'cancelled' THEN $3 ELSE cancelled_reason END,
           updated_at = now()
       WHERE id = $1`,
      [questId, to, input.reason ?? null],
    );
    await writeAudit(client, {
      actorUserId: userId,
      action: "quest.status_changed",
      entityType: "quest_instance",
      entityId: questId,
      metadata: { from, to, reason: input.reason ?? null },
    });
    if (to === "cancelled") {
      await enqueueOutbox(client, "quest.cancelled", {
        questInstanceId: questId,
        reason: input.reason,
      });
      await repository.insertQuestNotice(client, {
        questInstanceId: questId,
        noticeType: "cancelled",
        message: `Quest cancelled: ${input.reason}`,
        createdBy: userId,
      });
    }
    return { id: questId, status: to };
  });
}

export async function amendQuest(userId: string, questId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(questId)) throw new NotFoundError("Quest not found.");
  const parsed = amendQuestSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  assertSafeContent({ reason: input.reason, rules: input.rules, rewards: input.rewards });
  await enforceRateLimit(`quest:amend:${userId}`, RATE_LIMIT_POLICIES.questAmend);
  return withTransaction(async (client) => {
    const quest = await repository.lockQuest(client, questId);
    if (!quest) throw new NotFoundError("Quest not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!canManageQuestRole(role)) throw new NotFoundError("Quest not found.");
    if (!isQuestAmendmentAllowed(quest.status as QuestStatus)) {
      throw new AppError(
        "AMENDMENT_LOCKED",
        "This quest can no longer be amended in its current status.",
        409,
      );
    }
    const changes: Record<string, unknown> = {};
    if (input.rules !== undefined) changes.rules = input.rules;
    if (input.rewards !== undefined) changes.rewards = input.rewards;
    if (input.submissionDeadline !== undefined)
      changes.submissionDeadline = input.submissionDeadline;
    if (input.votingDeadline !== undefined) changes.votingDeadline = input.votingDeadline;

    const nextSubmission = input.submissionDeadline ?? toIso(quest.submission_deadline) ?? "";
    const nextVoting = input.votingDeadline ?? toIso(quest.voting_deadline) ?? "";
    if (new Date(nextSubmission) >= new Date(nextVoting)) {
      throw new AppError("INVALID_DEADLINES", "Voting must close after submissions close.", 422, {
        votingDeadline: ["Voting must close after submissions close."],
      });
    }
    await client.query(
      `UPDATE quest_instances
       SET rules = COALESCE($2, rules),
           rewards = COALESCE($3, rewards),
           submission_deadline = COALESCE($4::timestamptz, submission_deadline),
           voting_deadline = COALESCE($5::timestamptz, voting_deadline),
           updated_at = now()
       WHERE id = $1`,
      [
        questId,
        input.rules ?? null,
        input.rewards ?? null,
        input.submissionDeadline ?? null,
        input.votingDeadline ?? null,
      ],
    );
    const version = await repository.nextAmendmentVersion(client, questId);
    await repository.insertQuestAmendment(client, {
      questInstanceId: questId,
      actorId: userId,
      version,
      changes,
      reason: input.reason,
    });
    await repository.insertQuestNotice(client, {
      questInstanceId: questId,
      noticeType: "amendment",
      message: `Quest rules updated (version ${version}): ${input.reason}`,
      createdBy: userId,
    });
    await enqueueOutbox(client, "quest.amended", {
      questInstanceId: questId,
      version,
      reason: input.reason,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "quest.amended",
      entityType: "quest_instance",
      entityId: questId,
      metadata: { version, changes, reason: input.reason },
    });
    return { id: questId, version };
  });
}

export async function getQuestDetail(
  viewerId: string,
  questId: string,
): Promise<QuestDetail | null> {
  if (!UUID_PATTERN.test(questId)) return null;
  const row: QuestDetailRow | null = await repository.findQuestDetailRow(questId, viewerId);
  if (!row) return null;
  const viewerCanManage = canManageQuestRole(row.viewer_role);
  const viewerJoined = row.viewer_joined === true;
  const status = row.status as QuestStatus;
  const revealVotes =
    status === "finalized" ||
    status === "archived" ||
    new Date(row.voting_deadline).getTime() <= Date.now();
  const canSeeSubmissions =
    viewerCanManage || viewerJoined || status === "finalized" || status === "archived";

  const [
    participants,
    teamRows,
    notices,
    amendments,
    result,
    viewerXp,
    viewerBadges,
    viewerPortfolio,
    submissionRows,
    invitations,
    platformRole,
  ] = await Promise.all([
    repository.listQuestParticipants(questId),
    repository.listTeams(questId, viewerId),
    repository.listQuestNotices(questId),
    repository.listQuestAmendments(questId),
    repository.findQuestResult(questId),
    repository.listUserXp(viewerId, questId),
    repository.listUserBadges(viewerId, questId),
    repository.listUserPortfolio(viewerId, questId),
    canSeeSubmissions
      ? repository.listSubmissions(questId, viewerId, revealVotes)
      : Promise.resolve([] as SubmissionRow[]),
    viewerJoined
      ? repository.listPendingTeamInvitations(questId, viewerId)
      : Promise.resolve([] as TeamInvitationRow[]),
    repository.getPlatformRole(viewerId),
  ]);
  const adjustmentRows = result ? await repository.listResultAdjustments(result.id) : [];

  const [memberRows, submissionAssetLinks]: [TeamMemberRow[], repository.AssetLinkRow[]] =
    await Promise.all([
      repository.listTeamMembers(teamRows.map((team) => team.id)),
      repository.listSubmissionAssets(submissionRows.map((submission) => submission.id)),
    ]);
  const cloudName = getCloudName();
  const assetsBySubmission = new Map<string, AssetView[]>();
  for (const link of submissionAssetLinks) {
    const list = assetsBySubmission.get(link.parent_id) ?? [];
    list.push(...toAssetViews([link], cloudName));
    assetsBySubmission.set(link.parent_id, list);
  }
  const membersByTeam = new Map<string, TeamMemberView[]>();
  for (const member of memberRows) {
    const list = membersByTeam.get(member.team_id) ?? [];
    list.push({
      userId: member.user_id,
      username: member.username,
      displayName: member.display_name,
      role: member.role,
    });
    membersByTeam.set(member.team_id, list);
  }

  const teams: TeamView[] = teamRows.map((team: TeamRow) => ({
    id: team.id,
    name: team.name,
    purpose: team.purpose,
    leaderId: team.leader_id,
    leaderName: team.leader_name,
    skillsSought: Array.isArray(team.skills_sought) ? team.skills_sought : [],
    status: team.status,
    capacity: team.capacity === null ? null : Number(team.capacity),
    memberCount: Number(team.member_count ?? 0),
    viewerMember: team.viewer_member === true,
    members: membersByTeam.get(team.id) ?? [],
  }));

  return {
    ...toQuestSummary(row),
    viewerIsAdmin: platformRole === "admin",
    zoneName: row.zone_name,
    rules: row.rules,
    eligibility: row.eligibility,
    requiredSkills: Array.isArray(row.required_skills) ? row.required_skills : [],
    deliverables: row.deliverables,
    evidenceCriteria: row.evidence_criteria,
    safetyGuidance: row.safety_guidance,
    reviewDeadline: toIso(row.review_deadline),
    startAt: toIso(row.start_at),
    endAt: toIso(row.end_at),
    voteMode: row.vote_mode,
    tieBreak: row.tie_break,
    publishedAt: toIso(row.published_at),
    finalizedAt: toIso(row.finalized_at),
    cancelledReason: row.cancelled_reason,
    viewerVotedSubmissionId: row.viewer_voted_submission_id,
    transitions: questTransitionsFrom(status),
    isJoinable: isQuestJoinable(status, row.submission_deadline),
    isSubmitOpen: isSubmissionOpen(status, row.submission_deadline),
    isVotingOpen: isVotingOpen(status, row.voting_deadline),
    isFinalizeReady: isFinalizationReady(status, row.voting_deadline),
    amendmentAllowed: isQuestAmendmentAllowed(status),
    participants: participants.map((item) => ({
      userId: item.user_id,
      username: item.username,
      displayName: item.display_name,
    })),
    teams,
    invitations: invitations.map((invite: TeamInvitationRow) => ({
      id: invite.id,
      teamId: invite.team_id,
      teamName: invite.team_name,
      createdAt: toIso(invite.created_at) ?? "",
    })),
    submissions: submissionRows.map((submission) =>
      toSubmissionView(submission, viewerId, assetsBySubmission.get(submission.id) ?? []),
    ),
    notices: notices.map(toNoticeView),
    amendments: amendments.map(toAmendmentView),
    result: result ? toResultView(result, adjustmentRows.map(toAdjustmentView)) : null,
    viewerXp: viewerXp.map(toXpView),
    viewerBadges: viewerBadges.map(toBadgeView),
    viewerPortfolio: viewerPortfolio.map(toPortfolioView),
  };
}

export async function joinQuest(userId: string, questId: string, rawInput?: unknown) {
  if (!UUID_PATTERN.test(questId)) throw new NotFoundError("Quest not found.");
  const parsed = joinQuestSchema.safeParse(rawInput ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const action = parsed.data.action;
  await enforceRateLimit(`quest:join:${userId}`, RATE_LIMIT_POLICIES.questJoin);
  return withTransaction(async (client) => {
    const quest = await repository.lockQuest(client, questId);
    if (!quest) throw new NotFoundError("Quest not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!role) throw new NotFoundError("Quest not found.");
    if (action === "leave") {
      await client.query(
        "UPDATE quest_participants SET status = 'left', left_at = now() WHERE quest_instance_id = $1 AND user_id = $2 AND status = 'joined'",
        [questId, userId],
      );
      await writeAudit(client, {
        actorUserId: userId,
        action: "quest.left",
        entityType: "quest_instance",
        entityId: questId,
      });
      return { status: "left" };
    }
    const existing = await client.query<{ status: string }>(
      "SELECT status FROM quest_participants WHERE quest_instance_id = $1 AND user_id = $2",
      [questId, userId],
    );
    if (existing.rows[0]?.status === "joined") {
      return { status: "joined", alreadyJoined: true };
    }
    if (!isQuestJoinable(quest.status as QuestStatus, quest.submission_deadline)) {
      throw new AppError("JOIN_CLOSED", "This quest is not accepting participants now.", 409);
    }
    const count = await client.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM quest_participants WHERE quest_instance_id = $1 AND status = 'joined'",
      [questId],
    );
    if (quest.capacity !== null && Number(count.rows[0]?.count ?? 0) >= Number(quest.capacity)) {
      throw new AppError("QUEST_FULL", "This quest is full.", 409);
    }
    await client.query(
      `INSERT INTO quest_participants (quest_instance_id, user_id, status)
       VALUES ($1,$2,'joined')
       ON CONFLICT (quest_instance_id, user_id)
       DO UPDATE SET status = 'joined', joined_at = now(), left_at = NULL`,
      [questId, userId],
    );
    await writeAudit(client, {
      actorUserId: userId,
      action: "quest.joined",
      entityType: "quest_instance",
      entityId: questId,
    });
    return { status: "joined", alreadyJoined: false };
  });
}

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------

async function requireQuestParticipant(
  client: Parameters<typeof repository.findMemberRole>[0],
  questId: string,
  userId: string,
) {
  const result = await client.query<{ status: string }>(
    "SELECT status FROM quest_participants WHERE quest_instance_id = $1 AND user_id = $2",
    [questId, userId],
  );
  return result.rows[0]?.status === "joined";
}

export async function createTeam(userId: string, rawInput: unknown) {
  const parsed = createTeamSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  assertSafeContent({ name: input.name, purpose: input.purpose });
  await enforceRateLimit(`team:create:${userId}`, RATE_LIMIT_POLICIES.teamCreate);
  return withTransaction(async (client) => {
    const quest = await repository.lockQuest(client, input.questInstanceId);
    if (!quest) throw new NotFoundError("Quest not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!role) throw new NotFoundError("Quest not found.");
    const formatRow = await client.query<{ format: string }>(
      "SELECT format FROM quest_instances WHERE id = $1",
      [input.questInstanceId],
    );
    if (formatRow.rows[0]?.format === "individual") {
      throw new AppError("TEAM_NOT_ALLOWED", "This quest is individual-only.", 409);
    }
    if (!isQuestJoinable(quest.status as QuestStatus, quest.submission_deadline)) {
      throw new AppError(
        "TEAM_FORMATION_CLOSED",
        "Teams can no longer be formed for this quest.",
        409,
      );
    }
    if (!(await requireQuestParticipant(client, input.questInstanceId, userId))) {
      throw new AppError("MUST_JOIN", "Join the quest before creating a team.", 403);
    }
    const team = await repository.insertTeam(client, {
      questInstanceId: input.questInstanceId,
      name: input.name,
      purpose: input.purpose,
      leaderId: userId,
      skillsSought: input.skillsSought,
      capacity: input.capacity,
    });
    await repository.addTeamMember(client, { teamId: team.id, userId, role: "leader" });
    await writeAudit(client, {
      actorUserId: userId,
      action: "team.created",
      entityType: "team",
      entityId: team.id,
      metadata: { questInstanceId: input.questInstanceId },
    });
    return team;
  });
}

export async function teamAction(userId: string, teamId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(teamId)) throw new NotFoundError("Team not found.");
  const parsed = teamActionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const action = parsed.data.action;
  await enforceRateLimit(`team:join:${userId}`, RATE_LIMIT_POLICIES.teamJoin);
  return withTransaction(async (client) => {
    const team = await repository.lockTeam(client, teamId);
    if (!team) throw new NotFoundError("Team not found.");
    const quest = await repository.lockQuest(client, team.quest_instance_id);
    if (!quest) throw new NotFoundError("Team not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!role) throw new NotFoundError("Team not found.");
    if (action === "leave") {
      if (team.leader_id === userId) {
        throw new AppError("TRANSFER_REQUIRED", "Transfer team leadership before leaving.", 409);
      }
      await repository.leaveTeamMember(client, teamId, userId);
      await writeAudit(client, {
        actorUserId: userId,
        action: "team.left",
        entityType: "team",
        entityId: teamId,
      });
      return { status: "left" };
    }
    if (!isQuestJoinable(quest.status as QuestStatus, quest.submission_deadline)) {
      throw new AppError(
        "TEAM_FORMATION_CLOSED",
        "Teams can no longer be formed for this quest.",
        409,
      );
    }
    if (!(await requireQuestParticipant(client, team.quest_instance_id, userId))) {
      throw new AppError("MUST_JOIN", "Join the quest before joining a team.", 403);
    }
    if (team.capacity !== null) {
      const count = await repository.countActiveTeamMembers(client, teamId);
      if (count >= Number(team.capacity)) {
        throw new AppError("TEAM_FULL", "This team is full.", 409);
      }
    }
    await repository.addTeamMember(client, { teamId, userId, role: "member" });
    await writeAudit(client, {
      actorUserId: userId,
      action: "team.joined",
      entityType: "team",
      entityId: teamId,
    });
    return { status: "joined" };
  });
}

export async function inviteTeamMember(userId: string, teamId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(teamId)) throw new NotFoundError("Team not found.");
  const parsed = teamInvitationSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`team:invite:${userId}`, RATE_LIMIT_POLICIES.teamInvite);
  return withTransaction(async (client) => {
    const team = await repository.lockTeam(client, teamId);
    if (!team) throw new NotFoundError("Team not found.");
    if (team.leader_id !== userId) {
      throw new AppError("FORBIDDEN", "Only the team leader can invite members.", 403);
    }
    if (!(await requireQuestParticipant(client, team.quest_instance_id, parsed.data.inviteeId))) {
      throw new AppError("NOT_PARTICIPANT", "Invite a participant of this quest.", 422, {
        inviteeId: ["Invite a participant of this quest."],
      });
    }
    if (await repository.findActiveTeamMember(client, teamId, parsed.data.inviteeId)) {
      throw new AppError("ALREADY_MEMBER", "This member is already on the team.", 409);
    }
    await repository.upsertTeamInvitation(client, {
      teamId,
      inviteeId: parsed.data.inviteeId,
      invitedBy: userId,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "team.invited",
      entityType: "team",
      entityId: teamId,
      metadata: { inviteeId: parsed.data.inviteeId },
    });
    await enqueueOutbox(client, "team.invited", {
      teamId,
      inviteeId: parsed.data.inviteeId,
    });
    return { status: "invited" };
  });
}

export async function respondTeamInvitation(
  userId: string,
  invitationId: string,
  rawInput: unknown,
) {
  if (!UUID_PATTERN.test(invitationId)) throw new NotFoundError("Invitation not found.");
  const parsed = teamInvitationActionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`team:join:${userId}`, RATE_LIMIT_POLICIES.teamJoin);
  return withTransaction(async (client) => {
    const invitation = await repository.lockTeamInvitation(client, invitationId);
    if (!invitation || invitation.invitee_id !== userId) {
      throw new NotFoundError("Invitation not found.");
    }
    if (invitation.status !== "pending") {
      throw new AppError("INVITATION_CLOSED", "This invitation is no longer open.", 409);
    }
    if (parsed.data.action === "decline") {
      await repository.decideTeamInvitation(client, invitationId, "declined");
      return { status: "declined" };
    }
    const team = await repository.lockTeam(client, invitation.team_id);
    if (!team) throw new NotFoundError("Invitation not found.");
    if (team.capacity !== null) {
      const count = await repository.countActiveTeamMembers(client, team.id);
      if (count >= Number(team.capacity)) {
        throw new AppError("TEAM_FULL", "This team is full.", 409);
      }
    }
    await repository.addTeamMember(client, { teamId: team.id, userId, role: "member" });
    await repository.decideTeamInvitation(client, invitationId, "accepted");
    await writeAudit(client, {
      actorUserId: userId,
      action: "team.invitation_accepted",
      entityType: "team",
      entityId: team.id,
    });
    return { status: "accepted" };
  });
}

export async function transferTeamLeadership(userId: string, teamId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(teamId)) throw new NotFoundError("Team not found.");
  const parsed = teamTransferSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  return withTransaction(async (client) => {
    const team = await repository.lockTeam(client, teamId);
    if (!team) throw new NotFoundError("Team not found.");
    if (team.leader_id !== userId) {
      throw new AppError("FORBIDDEN", "Only the team leader can transfer leadership.", 403);
    }
    if (parsed.data.toUserId === userId) {
      throw new AppError("INVALID_TRANSFER", "Pick another team member.", 422, {
        toUserId: ["Pick another team member."],
      });
    }
    if (!(await repository.findActiveTeamMember(client, teamId, parsed.data.toUserId))) {
      throw new AppError("NOT_TEAM_MEMBER", "Pick an active member of this team.", 422, {
        toUserId: ["Pick an active member of this team."],
      });
    }
    await repository.transferTeamLeadership(client, {
      teamId,
      fromUserId: userId,
      toUserId: parsed.data.toUserId,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "team.leadership_transferred",
      entityType: "team",
      entityId: teamId,
      metadata: { toUserId: parsed.data.toUserId },
    });
    return { status: "transferred" };
  });
}

// ---------------------------------------------------------------------------
// Submissions and reviews (3.3)
// ---------------------------------------------------------------------------

export async function submitEvidence(userId: string, rawInput: unknown) {
  const parsed = submitEvidenceSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  assertSafeContent({
    title: input.title,
    textContent: input.textContent,
    contribution: input.contribution,
    evidence: input.evidence,
    projectUrl: input.projectUrl,
  });
  await enforceRateLimit(`submission:create:${userId}`, RATE_LIMIT_POLICIES.submissionCreate);
  return withTransaction(async (client) => {
    const quest = await repository.lockQuest(client, input.questInstanceId);
    if (!quest) throw new NotFoundError("Quest not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!role) throw new NotFoundError("Quest not found.");
    if (!isSubmissionOpen(quest.status as QuestStatus, quest.submission_deadline)) {
      throw new AppError("SUBMISSIONS_CLOSED", "Submissions are closed for this quest.", 409);
    }
    if (!(await requireQuestParticipant(client, input.questInstanceId, userId))) {
      throw new AppError("MUST_JOIN", "Join the quest before submitting evidence.", 403);
    }
    if (input.teamId) {
      const team = await client.query<{ quest_instance_id: string }>(
        "SELECT quest_instance_id FROM teams WHERE id = $1",
        [input.teamId],
      );
      if (team.rows[0]?.quest_instance_id !== input.questInstanceId) {
        throw new AppError("INVALID_TEAM", "That team is not part of this quest.", 422, {
          teamId: ["That team is not part of this quest."],
        });
      }
      if (!(await repository.findActiveTeamMember(client, input.teamId, userId))) {
        throw new AppError("INVALID_TEAM", "Join that team before submitting for it.", 403);
      }
    }
    const existing = await repository.findAuthorSubmissionForUpdate(
      client,
      input.questInstanceId,
      userId,
    );
    let submission;
    if (existing) {
      if (!isSubmissionAuthorEditAllowed(existing.status as SubmissionStatus)) {
        throw new AppError(
          "SUBMISSION_LOCKED",
          "This submission can no longer be edited. Its status is final.",
          409,
        );
      }
      submission = await repository.updateSubmissionRevision(client, {
        submissionId: existing.id,
        teamId: input.teamId,
        title: input.title,
        textContent: input.textContent,
        projectUrl: input.projectUrl,
        evidence: input.evidence,
        contribution: input.contribution,
      });
      await writeAudit(client, {
        actorUserId: userId,
        action: "submission.revised",
        entityType: "quest_submission",
        entityId: existing.id,
      });
    } else {
      submission = await repository.insertSubmission(client, {
        questInstanceId: input.questInstanceId,
        authorId: userId,
        teamId: input.teamId,
        title: input.title,
        textContent: input.textContent,
        projectUrl: input.projectUrl,
        evidence: input.evidence,
        contribution: input.contribution,
        version: 1,
      });
      await writeAudit(client, {
        actorUserId: userId,
        action: "submission.submitted",
        entityType: "quest_submission",
        entityId: submission.id,
      });
    }
    return submission;
  });
}

export async function reviewSubmission(userId: string, submissionId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(submissionId)) throw new NotFoundError("Submission not found.");
  const parsed = reviewSubmissionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  if (input.reason) assertSafeContent({ reason: input.reason });
  await enforceRateLimit(`submission:review:${userId}`, RATE_LIMIT_POLICIES.submissionReview);
  return withTransaction(async (client) => {
    const submission = await repository.lockSubmission(client, submissionId);
    if (!submission) throw new NotFoundError("Submission not found.");
    const quest = await repository.lockQuest(client, submission.quest_instance_id);
    if (!quest) throw new NotFoundError("Submission not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!canManageQuestRole(role)) throw new NotFoundError("Submission not found.");
    if (submission.author_id === userId) {
      throw new AppError("SELF_REVIEW", "You cannot review your own submission.", 403);
    }
    const from = submission.status as SubmissionStatus;
    if (!isSubmissionReviewAllowed(from, input.decision)) {
      throw new AppError("INVALID_TRANSITION", "That review decision is not allowed now.", 409);
    }
    await repository.setSubmissionStatus(client, submissionId, input.decision);
    await repository.insertSubmissionReview(client, {
      submissionId,
      reviewerId: userId,
      fromStatus: from,
      toStatus: input.decision,
      reason: input.reason ?? null,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "submission.reviewed",
      entityType: "quest_submission",
      entityId: submissionId,
      metadata: { from, to: input.decision, reason: input.reason ?? null },
    });
    await enqueueOutbox(client, "submission.reviewed", {
      submissionId,
      authorId: submission.author_id,
      questInstanceId: submission.quest_instance_id,
      decision: input.decision,
    });
    return { id: submissionId, status: input.decision };
  });
}

export async function withdrawSubmission(userId: string, submissionId: string) {
  if (!UUID_PATTERN.test(submissionId)) throw new NotFoundError("Submission not found.");
  return withTransaction(async (client) => {
    const submission = await repository.lockSubmission(client, submissionId);
    if (!submission || submission.author_id !== userId) {
      throw new NotFoundError("Submission not found.");
    }
    if (!isSubmissionAuthorEditAllowed(submission.status as SubmissionStatus)) {
      throw new AppError(
        "WITHDRAW_NOT_ALLOWED",
        "This submission can no longer be withdrawn.",
        409,
      );
    }
    await repository.setSubmissionStatus(client, submissionId, "withdrawn");
    await writeAudit(client, {
      actorUserId: userId,
      action: "submission.withdrawn",
      entityType: "quest_submission",
      entityId: submissionId,
    });
    return { id: submissionId, status: "withdrawn" };
  });
}

// ---------------------------------------------------------------------------
// Voting and finalization (3.3, 3.4)
// ---------------------------------------------------------------------------

export async function castVote(userId: string, questId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(questId)) throw new NotFoundError("Quest not found.");
  const parsed = castVoteSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const submissionId = parsed.data.submissionId;
  await enforceRateLimit(`vote:cast:${userId}`, RATE_LIMIT_POLICIES.voteCast);
  return withTransaction(async (client) => {
    const quest = await repository.lockQuest(client, questId);
    if (!quest) throw new NotFoundError("Quest not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!role) throw new NotFoundError("Quest not found.");
    if (quest.vote_mode === "none") {
      throw new AppError("VOTING_CLOSED", "Voting is not open for this quest.", 409);
    }
    if (!isVotingOpen(quest.status as QuestStatus, quest.voting_deadline)) {
      throw new AppError("VOTING_CLOSED", "Voting is not open.", 409);
    }
    const submission = await client.query<{ author_id: string; status: string }>(
      "SELECT author_id, status FROM quest_submissions WHERE id = $1 AND quest_instance_id = $2",
      [submissionId, questId],
    );
    if (!submission.rows[0] || submission.rows[0].status !== "approved") {
      throw new AppError("INVALID_SUBMISSION", "Only approved submissions can receive votes.", 422);
    }
    if (submission.rows[0].author_id === userId) {
      throw new AppError("SELF_VOTE", "You cannot vote for your own submission.", 422);
    }
    if (!(await requireQuestParticipant(client, questId, userId))) {
      throw new AppError("NOT_ELIGIBLE", "Only quest participants can vote.", 403);
    }
    await client.query(
      `INSERT INTO vote_eligibility_snapshots (quest_instance_id, voter_id, eligible, snapshot)
       VALUES ($1,$2,true,'{"participant":true}'::jsonb)
       ON CONFLICT (quest_instance_id, voter_id) DO UPDATE SET eligible = true, snapshot = EXCLUDED.snapshot`,
      [questId, userId],
    );
    const previous = await client.query<{ submission_id: string }>(
      "SELECT submission_id FROM votes WHERE quest_instance_id = $1 AND voter_id = $2",
      [questId, userId],
    );
    await client.query(
      `INSERT INTO votes (quest_instance_id, voter_id, submission_id)
       VALUES ($1,$2,$3)
       ON CONFLICT (quest_instance_id, voter_id)
       DO UPDATE SET submission_id = EXCLUDED.submission_id, updated_at = now()`,
      [questId, userId, submissionId],
    );
    await writeAudit(client, {
      actorUserId: userId,
      action: "vote.cast",
      entityType: "quest_instance",
      entityId: questId,
      metadata: {
        submissionId,
        previousSubmissionId: previous.rows[0]?.submission_id ?? null,
      },
    });
    return { status: "recorded", submissionId };
  });
}

export async function finalizeQuest(userId: string, questId: string) {
  if (!UUID_PATTERN.test(questId)) throw new NotFoundError("Quest not found.");
  await enforceRateLimit(`quest:finalize:${userId}`, RATE_LIMIT_POLICIES.questFinalize);
  return withTransaction(async (client) => {
    const quest = await repository.lockQuest(client, questId);
    if (!quest) throw new NotFoundError("Quest not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!canManageQuestRole(role)) throw new NotFoundError("Quest not found.");
    if (quest.status === "finalized" || quest.status === "archived") {
      const existing = await repository.findQuestResult(questId);
      return existing;
    }
    if (quest.status !== "voting") {
      throw new AppError("NOT_READY", "The quest must be in voting before finalization.", 409);
    }
    if (!isFinalizationReady(quest.status as QuestStatus, quest.voting_deadline)) {
      throw new AppError("VOTING_NOT_CLOSED", "The voting deadline has not passed.", 409);
    }
    const rows = await repository.listApprovedSubmissionsForFinalize(client, questId);
    const voteMode = quest.vote_mode as VoteMode;
    const sorted = rankSubmissionsForMode(
      voteMode,
      rows.map((row) => ({
        submissionId: row.id,
        voteCount: voteMode === "none" ? 0 : Number(row.vote_count ?? 0),
        submittedAt: row.submitted_at,
        approvedAt: row.approved_at,
        row,
      })),
    );
    const ranking = sorted.map((candidate, index) => ({
      rank: index + 1,
      submissionId: candidate.row.id,
      authorId: candidate.row.author_id,
      title: candidate.row.title,
      voteCount: candidate.voteCount,
    }));
    const explanation = finalizationExplanation(voteMode, ranking.length > 0);
    const inserted = await repository.insertQuestResult(client, {
      questInstanceId: questId,
      ranking,
      outcome: ranking.length > 0 ? "ranked" : "no_submission",
      explanation,
      rewardAllocation: { recognition: "Digital completion credit" },
      finalizedBy: userId,
    });
    const result = inserted ?? (await repository.findQuestResult(questId));
    for (const candidate of sorted) {
      const row = candidate.row;
      await repository.insertXpTransaction(client, {
        userId: row.author_id,
        sourceType: "quest_completion",
        sourceId: questId,
        reason: "Approved quest completion",
        amount: 100,
        actorId: userId,
        idempotencyKey: questXpIdempotencyKey(questId, row.author_id),
      });
      await repository.insertBadgeAward(client, {
        badgeKey: "quest_completed",
        userId: row.author_id,
        sourceType: "quest_completion",
        sourceId: questId,
        idempotencyKey: questBadgeIdempotencyKey(questId, "quest_completed", row.author_id),
      });
      await repository.insertPortfolioItem(client, {
        userId: row.author_id,
        questInstanceId: questId,
        submissionId: row.id,
        title: row.title,
      });
    }
    await client.query(
      "UPDATE quest_instances SET status = 'finalized', finalized_at = now(), updated_at = now() WHERE id = $1",
      [questId],
    );
    const leaderboard = await repository.listLeaderboardForZone(client, quest.zone_id);
    if (leaderboard.length > 0) {
      await repository.insertLeaderboardSnapshot(client, {
        zoneId: quest.zone_id,
        ranking: leaderboard.map((item) => ({ userId: item.user_id, totalXp: item.total_xp })),
      });
    }
    await writeAudit(client, {
      actorUserId: userId,
      action: "quest.finalized",
      entityType: "quest_instance",
      entityId: questId,
      metadata: { rankingCount: ranking.length },
    });
    await enqueueOutbox(client, "quest.finalized", {
      questInstanceId: questId,
      rankingCount: ranking.length,
    });
    return result;
  });
}

export async function adjustQuestResult(userId: string, questId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(questId)) throw new NotFoundError("Quest not found.");
  const parsed = adjustResultSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  return withTransaction(async (client) => {
    const platformRole = await repository.getPlatformRole(userId);
    if (platformRole !== "admin") {
      throw new AppError("FORBIDDEN", "Only platform admins can adjust finalized results.", 403);
    }
    const result = await repository.findQuestResult(questId);
    if (!result) throw new NotFoundError("Result not found.");
    await repository.insertResultAdjustment(client, {
      questResultId: result.id,
      actorId: userId,
      reason: parsed.data.reason,
      changes: parsed.data.changes,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "quest.result_adjusted",
      entityType: "quest_instance",
      entityId: questId,
      metadata: { reason: parsed.data.reason, changes: parsed.data.changes },
    });
    return { id: result.id, adjusted: true };
  });
}

export async function getQuestResult(questId: string) {
  if (!UUID_PATTERN.test(questId)) return null;
  const row = await repository.findQuestResult(questId);
  if (!row) return null;
  const adjustments = await repository.listResultAdjustments(row.id);
  return toResultView(row, adjustments.map(toAdjustmentView));
}

// ---------------------------------------------------------------------------
// Growth
// ---------------------------------------------------------------------------

export async function getGrowthSummary(userId: string): Promise<GrowthSummary> {
  const [xpTotal, xp, badges, portfolio] = await Promise.all([
    repository.getUserXpTotal(userId),
    repository.listUserXp(userId),
    repository.listUserBadges(userId),
    repository.listUserPortfolio(userId),
  ]);
  return {
    xpTotal,
    xp: xp.map(toXpView),
    badges: badges.map(toBadgeView),
    portfolio: portfolio.map(toPortfolioView),
  };
}

export { PROBLEM_STATUS_LABELS, QUEST_STATUS_LABELS };
