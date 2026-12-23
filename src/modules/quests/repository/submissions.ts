import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { SubmissionRow } from "./types";

// ---------------------------------------------------------------------------
// Submissions, reviews and votes
// ---------------------------------------------------------------------------

export async function listSubmissions(
  questId: string,
  viewerId: string,
  revealVotes: boolean,
): Promise<SubmissionRow[]> {
  const result = await query<SubmissionRow>(
    `SELECT s.id, s.quest_instance_id, s.author_id, s.team_id, s.title, s.text_content,
            s.project_url, s.evidence, s.contribution, s.status, s.version, s.submitted_at, s.created_at,
            u.username AS author_username, u.display_name AS author_name,
            CASE WHEN $3::boolean THEN (SELECT COUNT(*)::int FROM votes v WHERE v.submission_id = s.id) ELSE NULL END AS vote_count,
            EXISTS (SELECT 1 FROM votes v2 WHERE v2.quest_instance_id = s.quest_instance_id AND v2.voter_id = $2 AND v2.submission_id = s.id) AS viewer_voted,
            (SELECT sr.reason FROM submission_reviews sr WHERE sr.submission_id = s.id ORDER BY sr.created_at DESC LIMIT 1) AS latest_review_reason
     FROM quest_submissions s
     JOIN users u ON u.id = s.author_id
     WHERE s.quest_instance_id = $1
       AND s.status NOT IN ('draft','withdrawn')
     ORDER BY s.created_at ASC
     LIMIT 100`,
    [questId, viewerId, revealVotes],
  );
  return result.rows;
}

export async function lockSubmission(client: PoolClient, submissionId: string) {
  const result = await client.query<{
    id: string;
    quest_instance_id: string;
    author_id: string;
    status: string;
    title: string;
  }>(
    `SELECT s.id, s.quest_instance_id, s.author_id, s.status, s.title
     FROM quest_submissions s WHERE s.id = $1 FOR UPDATE`,
    [submissionId],
  );
  return result.rows[0] ?? null;
}

export async function findAuthorSubmissionForUpdate(
  client: PoolClient,
  questInstanceId: string,
  authorId: string,
) {
  const result = await client.query<{
    id: string;
    status: string;
    version: number;
  }>(
    `SELECT id, status, version FROM quest_submissions
     WHERE quest_instance_id = $1 AND author_id = $2
     ORDER BY version DESC LIMIT 1 FOR UPDATE`,
    [questInstanceId, authorId],
  );
  return result.rows[0] ?? null;
}

export async function insertSubmission(
  client: PoolClient,
  input: {
    questInstanceId: string;
    authorId: string;
    teamId?: string;
    title: string;
    textContent?: string;
    projectUrl?: string;
    evidence: string[];
    contribution?: string;
    version: number;
  },
) {
  const result = await client.query(
    `INSERT INTO quest_submissions
       (quest_instance_id, author_id, team_id, title, text_content, project_url, evidence,
        contribution, status, version, submitted_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'submitted',$9,now())
     RETURNING *`,
    [
      input.questInstanceId,
      input.authorId,
      input.teamId ?? null,
      input.title,
      input.textContent ?? null,
      input.projectUrl ?? null,
      JSON.stringify(input.evidence),
      input.contribution ?? null,
      input.version,
    ],
  );
  return result.rows[0];
}

export async function updateSubmissionRevision(
  client: PoolClient,
  input: {
    submissionId: string;
    teamId?: string;
    title: string;
    textContent?: string;
    projectUrl?: string;
    evidence: string[];
    contribution?: string;
  },
) {
  const result = await client.query(
    `UPDATE quest_submissions
     SET team_id = $2, title = $3, text_content = $4, project_url = $5, evidence = $6::jsonb,
         contribution = $7, status = 'submitted', submitted_at = now(), updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [
      input.submissionId,
      input.teamId ?? null,
      input.title,
      input.textContent ?? null,
      input.projectUrl ?? null,
      JSON.stringify(input.evidence),
      input.contribution ?? null,
    ],
  );
  return result.rows[0];
}

export async function setSubmissionStatus(
  client: PoolClient,
  submissionId: string,
  status: string,
): Promise<void> {
  await client.query("UPDATE quest_submissions SET status = $2, updated_at = now() WHERE id = $1", [
    submissionId,
    status,
  ]);
}

export async function insertSubmissionReview(
  client: PoolClient,
  input: {
    submissionId: string;
    reviewerId: string;
    fromStatus: string;
    toStatus: string;
    reason: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO submission_reviews (submission_id, reviewer_id, from_status, to_status, reason)
     VALUES ($1,$2,$3,$4,$5)`,
    [input.submissionId, input.reviewerId, input.fromStatus, input.toStatus, input.reason],
  );
}
