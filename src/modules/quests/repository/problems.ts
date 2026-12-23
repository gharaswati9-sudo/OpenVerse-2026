import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { ListCursor, ProblemRow, ProblemCommentRow, ProblemHistoryRow } from "./types";

// ---------------------------------------------------------------------------
// Problems
// ---------------------------------------------------------------------------

export async function listProblems(
  viewerId: string,
  cursor: ListCursor | null,
  limit: number,
): Promise<ProblemRow[]> {
  const result = await query<ProblemRow>(
    `SELECT p.id, p.zone_id, p.created_by, z.name AS zone_name, z.slug AS zone_slug,
      p.title, p.context, p.category, p.desired_outcome, p.safety_considerations, p.area_label,
      p.status, p.created_at,
      zm.role AS viewer_role,
      EXISTS (SELECT 1 FROM problem_supports s WHERE s.problem_id = p.id AND s.user_id = $1) AS viewer_supported,
      (SELECT COUNT(*)::int FROM problem_supports s WHERE s.problem_id = p.id) AS support_count,
      (SELECT COUNT(*)::int FROM problem_comments c WHERE c.problem_id = p.id) AS comment_count
     FROM problems p
     JOIN zones z ON z.id = p.zone_id
     LEFT JOIN zone_members zm ON zm.zone_id = z.id AND zm.user_id = $1
     WHERE z.deleted_at IS NULL
       AND z.archived_at IS NULL
       AND (z.visibility = 'public' OR zm.user_id IS NOT NULL)
       AND ($2::timestamptz IS NULL OR (p.created_at, p.id) < ($2::timestamptz, $3::uuid))
     ORDER BY p.created_at DESC, p.id DESC
     LIMIT $4`,
    [viewerId, cursor?.createdAt ?? null, cursor?.id ?? null, limit],
  );
  return result.rows;
}

export async function listProblemComments(problemIds: string[]): Promise<ProblemCommentRow[]> {
  if (problemIds.length === 0) return [];
  const result = await query<ProblemCommentRow>(
    `SELECT c.id, c.problem_id, c.author_id, u.username AS author_username,
            u.display_name AS author_name, c.body, c.created_at
     FROM problem_comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.problem_id = ANY($1::uuid[])
     ORDER BY c.created_at ASC
     LIMIT 500`,
    [problemIds],
  );
  return result.rows;
}

export async function listProblemHistory(problemIds: string[]): Promise<ProblemHistoryRow[]> {
  if (problemIds.length === 0) return [];
  const result = await query<ProblemHistoryRow>(
    `SELECT h.id, h.problem_id, h.from_status, h.to_status, h.reason,
            u.display_name AS actor_name, h.created_at
     FROM problem_status_history h
     LEFT JOIN users u ON u.id = h.actor_id
     WHERE h.problem_id = ANY($1::uuid[])
     ORDER BY h.created_at ASC
     LIMIT 500`,
    [problemIds],
  );
  return result.rows;
}

export async function createProblem(
  client: PoolClient,
  input: {
    zoneId: string;
    userId: string;
    title: string;
    context: string;
    category: string;
    desiredOutcome: string;
    safetyConsiderations?: string;
    areaLabel?: string;
  },
) {
  const result = await client.query(
    `INSERT INTO problems (zone_id, created_by, title, context, category, desired_outcome, safety_considerations, area_label)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [
      input.zoneId,
      input.userId,
      input.title,
      input.context,
      input.category,
      input.desiredOutcome,
      input.safetyConsiderations ?? null,
      input.areaLabel ?? null,
    ],
  );
  return result.rows[0];
}

export async function addProblemComment(
  client: PoolClient,
  input: { problemId: string; authorId: string; body: string },
) {
  const result = await client.query(
    `INSERT INTO problem_comments (problem_id, author_id, body)
     VALUES ($1,$2,$3)
     RETURNING id, problem_id, author_id, body, created_at`,
    [input.problemId, input.authorId, input.body],
  );
  return result.rows[0];
}

export async function findProblemForUpdate(client: PoolClient, problemId: string) {
  const result = await client.query<{
    id: string;
    zone_id: string;
    created_by: string;
    status: string;
    title: string;
  }>("SELECT id, zone_id, created_by, status, title FROM problems WHERE id = $1 FOR UPDATE", [
    problemId,
  ]);
  return result.rows[0] ?? null;
}

export async function findProblemById(
  client: PoolClient,
  problemId: string,
): Promise<{ id: string; zone_id: string; status: string; title: string } | null> {
  const result = await client.query<{
    id: string;
    zone_id: string;
    status: string;
    title: string;
  }>("SELECT id, zone_id, status, title FROM problems WHERE id = $1", [problemId]);
  return result.rows[0] ?? null;
}

export async function insertProblemHistory(
  client: PoolClient,
  input: {
    problemId: string;
    actorId: string;
    fromStatus: string | null;
    toStatus: string;
    reason: string;
  },
) {
  await client.query(
    `INSERT INTO problem_status_history (problem_id, actor_id, from_status, to_status, reason)
     VALUES ($1,$2,$3,$4,$5)`,
    [input.problemId, input.actorId, input.fromStatus, input.toStatus, input.reason],
  );
}

export async function setProblemStatus(
  client: PoolClient,
  problemId: string,
  status: string,
): Promise<void> {
  await client.query("UPDATE problems SET status = $2, updated_at = now() WHERE id = $1", [
    problemId,
    status,
  ]);
}
