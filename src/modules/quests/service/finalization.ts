import "server-only";
import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { enqueueOutbox, writeAudit } from "@/modules/shared/events";
import {
  canManageQuestRole,
  QUEST_COMPLETION_XP,
  finalizationExplanation,
  isFinalizationReady,
  isVotingOpen,
  questBadgeIdempotencyKey,
  questXpIdempotencyKey,
  rankSubmissionsForMode,
  type QuestStatus,
  type VoteMode,
} from "@/modules/quests/policy";
import * as repository from "@/modules/quests/repository";
import { adjustResultSchema, castVoteSchema } from "@/modules/quests/schema";
import { UUID_PATTERN, invalidInput, enforceRateLimit } from "./shared";
import type { GrowthSummary } from "./types";
import { toXpView, toBadgeView, toPortfolioView, toResultView, toAdjustmentView } from "./mappers";
import { requireQuestParticipant } from "./teams";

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
        amount: QUEST_COMPLETION_XP,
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
