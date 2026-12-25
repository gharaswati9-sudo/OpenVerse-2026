import "server-only";
import { query, withTransaction } from "@/lib/db";
import { encodeCursor } from "@/lib/cursor";
import { sortByOwnZoneFirst } from "@/lib/zone-priority";
import { AppError, NotFoundError } from "@/lib/errors";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { getCloudName } from "@/lib/storage";
import { enqueueOutbox, writeAudit } from "@/modules/shared/events";
import {
  canManageQuestRole,
  isFinalizationReady,
  isProblemConvertible,
  isQuestAmendmentAllowed,
  isQuestJoinable,
  isSubmissionOpen,
  isVotingOpen,
  questTransitionAllowed,
  questTransitionsFrom,
  type ProblemStatus,
  type QuestStatus,
} from "@/modules/quests/policy";
import * as repository from "@/modules/quests/repository";
import * as zonesRepository from "@/modules/zones/repository";
import type {
  QuestDetailRow,
  SubmissionRow,
  TeamInvitationRow,
  TeamMemberRow,
  TeamRow,
} from "@/modules/quests/repository";
import {
  amendQuestSchema,
  createQuestSchema,
  joinQuestSchema,
  questCommentSchema,
  transitionQuestSchema,
} from "@/modules/quests/schema";
import {
  UUID_PATTERN,
  invalidInput,
  enforceRateLimit,
  toIso,
  assertSafeContent,
  parseListQuery,
} from "./shared";
import type {
  AssetView,
  QuestCommentView,
  QuestListResult,
  QuestDetail,
  TeamMemberView,
  TeamView,
  ZoneOption,
} from "./types";
import {
  toAssetViews,
  toQuestSummary,
  toNoticeView,
  toAmendmentView,
  toXpView,
  toBadgeView,
  toPortfolioView,
  toResultView,
  toAdjustmentView,
  toSubmissionView,
} from "./mappers";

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
// Quests (3.2)
// ---------------------------------------------------------------------------

export async function listQuests(viewerId: string, rawQuery?: unknown): Promise<QuestListResult> {
  const { cursor, limit } = parseListQuery(rawQuery);
  const rows = await repository.listQuests(viewerId, cursor, limit + 1);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const ownZoneIds = await zonesRepository.listViewerZoneIds(viewerId);
  const items = sortByOwnZoneFirst(page.map(toQuestSummary), ownZoneIds);
  return {
    items,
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
    commentRows,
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
    repository.listQuestComments(questId),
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

  const comments: QuestCommentView[] = commentRows.map((comment) => ({
    id: comment.id,
    authorId: comment.author_id,
    authorName: comment.author_name ?? comment.author_username ?? "Zonbify member",
    body: comment.body,
    createdAt: toIso(comment.created_at) ?? "",
  }));

  return {
    ...toQuestSummary(row),
    viewerIsAdmin: platformRole === "admin",
    viewerInZone: row.viewer_role !== null,
    comments,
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
    if (!role) {
      throw new AppError(
        "ZONE_MEMBERSHIP_REQUIRED",
        "Join this Zone before you join its quests.",
        403,
      );
    }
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

export async function addQuestComment(userId: string, questId: string, rawInput: unknown) {
  if (!UUID_PATTERN.test(questId)) throw new NotFoundError("Quest not found.");
  const parsed = questCommentSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  assertSafeContent({ body: parsed.data.body });
  await enforceRateLimit(`quest:comment:${userId}`, RATE_LIMIT_POLICIES.questComment);
  return withTransaction(async (client) => {
    const quest = await repository.lockQuest(client, questId);
    if (!quest) throw new NotFoundError("Quest not found.");
    const role = await repository.findMemberRole(client, quest.zone_id, userId);
    if (!role) {
      throw new AppError(
        "ZONE_MEMBERSHIP_REQUIRED",
        "Join this Zone before you comment on its quests.",
        403,
      );
    }
    const comment = await repository.addQuestComment(client, {
      questId,
      authorId: userId,
      body: parsed.data.body,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "quest.commented",
      entityType: "quest_instance",
      entityId: questId,
    });
    return comment;
  });
}
