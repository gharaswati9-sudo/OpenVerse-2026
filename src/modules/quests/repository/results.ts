import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { NoticeRow, AmendmentRow, QuestResultRow } from "./types";

// ---------------------------------------------------------------------------
// Notices, amendments, results, growth
// ---------------------------------------------------------------------------

export async function insertQuestNotice(
  client: PoolClient,
  input: { questInstanceId: string; noticeType: string; message: string; createdBy: string },
): Promise<void> {
  await client.query(
    `INSERT INTO quest_notices (quest_instance_id, notice_type, message, created_by)
     VALUES ($1,$2,$3,$4)`,
    [input.questInstanceId, input.noticeType, input.message, input.createdBy],
  );
}

export async function listQuestNotices(questId: string): Promise<NoticeRow[]> {
  const result = await query<NoticeRow>(
    `SELECT n.id, n.notice_type, n.message, u.display_name AS actor_name, n.created_at
     FROM quest_notices n
     LEFT JOIN users u ON u.id = n.created_by
     WHERE n.quest_instance_id = $1
     ORDER BY n.created_at DESC
     LIMIT 50`,
    [questId],
  );
  return result.rows;
}

export async function insertQuestAmendment(
  client: PoolClient,
  input: {
    questInstanceId: string;
    actorId: string;
    version: number;
    changes: Record<string, unknown>;
    reason: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO quest_amendments (quest_instance_id, actor_id, version, changes, reason)
     VALUES ($1,$2,$3,$4::jsonb,$5)`,
    [
      input.questInstanceId,
      input.actorId,
      input.version,
      JSON.stringify(input.changes),
      input.reason,
    ],
  );
}

export async function nextAmendmentVersion(client: PoolClient, questId: string): Promise<number> {
  const result = await client.query<{ next: number }>(
    "SELECT COALESCE(MAX(version), 0)::int + 1 AS next FROM quest_amendments WHERE quest_instance_id = $1",
    [questId],
  );
  return result.rows[0]?.next ?? 1;
}

export async function listQuestAmendments(questId: string): Promise<AmendmentRow[]> {
  const result = await query<AmendmentRow>(
    `SELECT a.id, a.version, a.changes, a.reason, u.display_name AS actor_name, a.created_at
     FROM quest_amendments a
     LEFT JOIN users u ON u.id = a.actor_id
     WHERE a.quest_instance_id = $1
     ORDER BY a.version DESC
     LIMIT 50`,
    [questId],
  );
  return result.rows;
}

export async function listApprovedSubmissionsForFinalize(
  client: PoolClient,
  questId: string,
): Promise<
  Array<{
    id: string;
    author_id: string;
    title: string;
    submitted_at: Date | string | null;
    vote_count: number;
    approved_at: Date | string | null;
  }>
> {
  const result = await client.query<{
    id: string;
    author_id: string;
    title: string;
    submitted_at: Date | string | null;
    vote_count: number;
    approved_at: Date | string | null;
  }>(
    `SELECT s.id, s.author_id, s.title, s.submitted_at,
            (SELECT COUNT(*)::int FROM votes v WHERE v.submission_id = s.id) AS vote_count,
            (SELECT MAX(sr.created_at) FROM submission_reviews sr WHERE sr.submission_id = s.id AND sr.to_status = 'approved') AS approved_at
     FROM quest_submissions s
     WHERE s.quest_instance_id = $1 AND s.status = 'approved'
     ORDER BY s.submitted_at ASC NULLS LAST, s.id ASC
     LIMIT 500`,
    [questId],
  );
  return result.rows;
}

export async function insertQuestResult(
  client: PoolClient,
  input: {
    questInstanceId: string;
    ranking: Array<Record<string, unknown>>;
    outcome: string;
    explanation: string;
    rewardAllocation: Record<string, unknown>;
    finalizedBy: string;
  },
): Promise<QuestResultRow | null> {
  const result = await client.query<QuestResultRow>(
    `INSERT INTO quest_results
       (quest_instance_id, ranking, outcome, explanation, reward_allocation, finalized_by)
     VALUES ($1,$2::jsonb,$3,$4,$5::jsonb,$6)
     ON CONFLICT (quest_instance_id) DO NOTHING
     RETURNING *`,
    [
      input.questInstanceId,
      JSON.stringify(input.ranking),
      input.outcome,
      input.explanation,
      JSON.stringify(input.rewardAllocation),
      input.finalizedBy,
    ],
  );
  return result.rows[0] ?? null;
}

export async function findQuestResult(questId: string): Promise<QuestResultRow | null> {
  const result = await query<QuestResultRow>(
    "SELECT * FROM quest_results WHERE quest_instance_id = $1",
    [questId],
  );
  return result.rows[0] ?? null;
}

export async function insertXpTransaction(
  client: PoolClient,
  input: {
    userId: string;
    sourceType: string;
    sourceId: string;
    reason: string;
    amount: number;
    actorId: string;
    idempotencyKey: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO xp_transactions
       (user_id, source_type, source_id, reason, amount, actor_id, idempotency_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [
      input.userId,
      input.sourceType,
      input.sourceId,
      input.reason,
      input.amount,
      input.actorId,
      input.idempotencyKey,
    ],
  );
}

export async function insertBadgeAward(
  client: PoolClient,
  input: {
    badgeKey: string;
    userId: string;
    sourceType: string;
    sourceId: string;
    idempotencyKey: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO badge_awards (badge_id, user_id, source_type, source_id, evidence, idempotency_key)
     SELECT b.id, $2, $3, $4::uuid, jsonb_build_object('sourceId', $5::text), $6
     FROM badges b
     WHERE b.key = $1
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [
      input.badgeKey,
      input.userId,
      input.sourceType,
      input.sourceId,
      input.sourceId,
      input.idempotencyKey,
    ],
  );
}

export async function insertPortfolioItem(
  client: PoolClient,
  input: {
    userId: string;
    questInstanceId: string;
    submissionId: string;
    title: string;
  },
): Promise<void> {
  const exists = await client.query<{ id: string }>(
    `SELECT id FROM portfolio_items
     WHERE user_id = $1 AND quest_instance_id = $2 AND submission_id = $3
     LIMIT 1`,
    [input.userId, input.questInstanceId, input.submissionId],
  );
  if (exists.rows[0]) return;
  await client.query(
    `INSERT INTO portfolio_items (user_id, quest_instance_id, submission_id, title, individual_contribution, evidence)
     VALUES ($1,$2,$3,$4,'Submission approved and completed','{"verified":true}'::jsonb)`,
    [input.userId, input.questInstanceId, input.submissionId, input.title],
  );
}

export async function insertLeaderboardSnapshot(
  client: PoolClient,
  input: { zoneId: string; ranking: Array<Record<string, unknown>> },
): Promise<void> {
  await client.query(
    `INSERT INTO leaderboard_snapshots (scope_type, scope_id, ranking)
     VALUES ('zone', $1, $2::jsonb)`,
    [input.zoneId, JSON.stringify(input.ranking)],
  );
}

export async function listLeaderboardForZone(
  client: PoolClient,
  zoneId: string,
): Promise<Array<{ user_id: string; total_xp: number }>> {
  const result = await client.query<{ user_id: string; total_xp: number }>(
    `SELECT x.user_id, SUM(x.amount)::int AS total_xp
     FROM xp_transactions x
     JOIN quest_instances q ON q.id = x.source_id
     WHERE q.zone_id = $1
     GROUP BY x.user_id
     ORDER BY total_xp DESC, x.user_id ASC
     LIMIT 50`,
    [zoneId],
  );
  return result.rows;
}

export async function insertResultAdjustment(
  client: PoolClient,
  input: {
    questResultId: string;
    actorId: string;
    reason: string;
    changes: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO result_adjustments (quest_result_id, actor_id, reason, changes)
     VALUES ($1,$2,$3,$4::jsonb)`,
    [input.questResultId, input.actorId, input.reason, JSON.stringify(input.changes)],
  );
}

export interface ResultAdjustmentRow {
  id: string;
  actor_id: string;
  actor_name: string | null;
  actor_username: string | null;
  reason: string;
  changes: Record<string, unknown>;
  created_at: Date | string;
}

export async function listResultAdjustments(questResultId: string): Promise<ResultAdjustmentRow[]> {
  const result = await query<ResultAdjustmentRow>(
    `SELECT ra.id, ra.actor_id, u.display_name AS actor_name, u.username AS actor_username,
            ra.reason, ra.changes, ra.created_at
     FROM result_adjustments ra
     JOIN users u ON u.id = ra.actor_id
     WHERE ra.quest_result_id = $1
     ORDER BY ra.created_at ASC`,
    [questResultId],
  );
  return result.rows;
}
