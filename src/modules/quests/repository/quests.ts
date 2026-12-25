import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { ListCursor, QuestRow, QuestDetailRow } from "./types";

// ---------------------------------------------------------------------------
// Quests
// ---------------------------------------------------------------------------

export async function listQuests(
  viewerId: string,
  cursor: ListCursor | null,
  limit: number,
): Promise<QuestRow[]> {
  const result = await query<QuestRow>(
    `SELECT q.id, q.zone_id, q.created_by, z.name AS zone_name, z.slug AS zone_slug,
      q.title, q.goal, q.brief, q.category, q.difficulty, q.format, q.mode, q.quest_type,
      q.status, q.capacity, q.submission_deadline, q.voting_deadline, q.rewards, q.created_at,
      zm.role AS viewer_role,
      EXISTS (SELECT 1 FROM quest_participants qp WHERE qp.quest_instance_id = q.id AND qp.user_id = $1 AND qp.status = 'joined') AS viewer_joined,
      (SELECT COUNT(*)::int FROM quest_participants qp WHERE qp.quest_instance_id = q.id AND qp.status = 'joined') AS participant_count,
      (SELECT COUNT(*)::int FROM quest_submissions qs WHERE qs.quest_instance_id = q.id AND qs.status NOT IN ('draft','withdrawn','hidden')) AS submission_count
     FROM quest_instances q
     JOIN zones z ON z.id = q.zone_id
     LEFT JOIN zone_members zm ON zm.zone_id = z.id AND zm.user_id = $1
     WHERE z.deleted_at IS NULL
       AND z.archived_at IS NULL
       AND (z.visibility = 'public' OR zm.user_id IS NOT NULL)
       AND (q.status <> 'draft' OR zm.role IN ('owner','leader','moderator'))
       AND ($2::timestamptz IS NULL OR (q.created_at, q.id) < ($2::timestamptz, $3::uuid))
     ORDER BY q.created_at DESC, q.id DESC
     LIMIT $4`,
    [viewerId, cursor?.createdAt ?? null, cursor?.id ?? null, limit],
  );
  return result.rows;
}

export async function createQuest(
  client: PoolClient,
  input: {
    zoneId: string;
    userId: string;
    title: string;
    goal: string;
    brief: string;
    category: string;
    difficulty: string;
    rules: string;
    eligibility?: string;
    format: "individual" | "team" | "either";
    mode: "online" | "offline" | "hybrid";
    voteMode: "none" | "community" | "hybrid";
    questType: "Invent" | "Explore" | "Impact" | "Experiment" | "Mystery";
    capacity: number | null;
    requiredSkills: string[];
    deliverables: string;
    evidenceCriteria: string;
    safetyGuidance: string;
    rewards: string;
    startAt?: string;
    endAt?: string;
    reviewDeadline?: string;
    submissionDeadline: string;
    votingDeadline: string;
  },
) {
  const result = await client.query(
    `INSERT INTO quest_instances (
       zone_id, created_by, title, goal, brief, category, difficulty, rules, eligibility,
       format, mode, quest_type, capacity, required_skills, deliverables, evidence_criteria,
       safety_guidance, rewards, start_at, end_at, submission_deadline, review_deadline,
       voting_deadline, vote_mode, status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,'draft')
     RETURNING *`,
    [
      input.zoneId,
      input.userId,
      input.title,
      input.goal,
      input.brief,
      input.category,
      input.difficulty,
      input.rules,
      input.eligibility ?? null,
      input.format,
      input.mode,
      input.questType,
      input.capacity ?? null,
      input.requiredSkills,
      input.deliverables,
      input.evidenceCriteria,
      input.safetyGuidance,
      input.rewards,
      input.startAt ?? null,
      input.endAt ?? null,
      input.submissionDeadline,
      input.reviewDeadline ?? null,
      input.votingDeadline,
      input.voteMode,
    ],
  );
  return result.rows[0];
}

export async function linkProblemToQuest(
  client: PoolClient,
  input: { problemId: string; questInstanceId: string; linkedBy: string },
): Promise<void> {
  await client.query(
    "INSERT INTO problem_quest_links (problem_id, quest_instance_id, linked_by) VALUES ($1,$2,$3)",
    [input.problemId, input.questInstanceId, input.linkedBy],
  );
}

export async function lockQuest(client: PoolClient, questId: string) {
  const result = await client.query<{
    id: string;
    zone_id: string;
    status: string;
    capacity: number | null;
    vote_mode: string;
    rules: string;
    rewards: string;
    submission_deadline: Date | string;
    voting_deadline: Date | string;
    cancelled_at: Date | string | null;
  }>(
    `SELECT id, zone_id, status, capacity, vote_mode, rules, rewards,
            submission_deadline, voting_deadline, cancelled_at
     FROM quest_instances WHERE id = $1 FOR UPDATE`,
    [questId],
  );
  return result.rows[0] ?? null;
}

export async function findQuestDetailRow(
  questId: string,
  viewerId: string,
): Promise<QuestDetailRow | null> {
  const result = await query<QuestDetailRow>(
    `SELECT q.*, z.name AS zone_name, z.slug AS zone_slug,
            z.visibility AS zone_visibility, z.owner_id AS zone_owner_id,
            zm.role AS viewer_role,
            EXISTS (SELECT 1 FROM quest_participants qp WHERE qp.quest_instance_id = q.id AND qp.user_id = $2 AND qp.status = 'joined') AS viewer_joined,
            (SELECT v.submission_id FROM votes v WHERE v.quest_instance_id = q.id AND v.voter_id = $2) AS viewer_voted_submission_id,
            (SELECT COUNT(*)::int FROM quest_participants qp WHERE qp.quest_instance_id = q.id AND qp.status = 'joined') AS participant_count,
            (SELECT COUNT(*)::int FROM quest_submissions qs WHERE qs.quest_instance_id = q.id AND qs.status NOT IN ('draft','withdrawn','hidden')) AS submission_count
     FROM quest_instances q
     JOIN zones z ON z.id = q.zone_id
     LEFT JOIN zone_members zm ON zm.zone_id = z.id AND zm.user_id = $2
     WHERE q.id = $1
       AND z.deleted_at IS NULL
       AND z.archived_at IS NULL
       AND (z.visibility = 'public' OR zm.user_id IS NOT NULL)
       AND (q.status <> 'draft' OR zm.role IN ('owner','leader','moderator'))`,
    [questId, viewerId],
  );
  return result.rows[0] ?? null;
}

export async function listQuestComments(questId: string) {
  const result = await query<{
    id: string;
    author_id: string;
    author_name: string | null;
    author_username: string | null;
    body: string;
    created_at: Date | string;
  }>(
    `SELECT qc.id, qc.author_id, u.username AS author_username,
            u.display_name AS author_name, qc.body, qc.created_at
     FROM quest_comments qc
     JOIN users u ON u.id = qc.author_id
     WHERE qc.quest_instance_id = $1 AND qc.status = 'published'
     ORDER BY qc.created_at ASC
     LIMIT 200`,
    [questId],
  );
  return result.rows;
}

export async function addQuestComment(
  client: PoolClient,
  input: { questId: string; authorId: string; body: string },
) {
  const result = await client.query<{ id: string }>(
    `INSERT INTO quest_comments (quest_instance_id, author_id, body)
     VALUES ($1,$2,$3)
     RETURNING id`,
    [input.questId, input.authorId, input.body],
  );
  return result.rows[0];
}

export async function listQuestParticipants(questId: string) {
  const result = await query<{
    user_id: string;
    username: string | null;
    display_name: string | null;
  }>(
    `SELECT qp.user_id, u.username, u.display_name
     FROM quest_participants qp
     JOIN users u ON u.id = qp.user_id
     WHERE qp.quest_instance_id = $1 AND qp.status = 'joined'
     ORDER BY qp.joined_at ASC
     LIMIT 200`,
    [questId],
  );
  return result.rows;
}
