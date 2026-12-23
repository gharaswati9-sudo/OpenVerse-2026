import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";

export interface ListCursor {
  createdAt: string;
  id: string;
}

export interface ProblemRow {
  id: string;
  zone_id: string;
  zone_name: string;
  zone_slug: string;
  created_by: string;
  title: string;
  context: string;
  category: string;
  desired_outcome: string;
  safety_considerations: string | null;
  area_label: string | null;
  status: string;
  viewer_role: string | null;
  viewer_supported: boolean;
  support_count: number;
  comment_count: number;
  created_at: Date | string;
}

export interface ProblemCommentRow {
  id: string;
  problem_id: string;
  author_id: string;
  author_username: string | null;
  author_name: string | null;
  body: string;
  created_at: Date | string;
}

export interface ProblemHistoryRow {
  id: string;
  problem_id: string;
  from_status: string | null;
  to_status: string;
  reason: string;
  actor_name: string | null;
  created_at: Date | string;
}

export interface QuestRow {
  id: string;
  zone_id: string;
  zone_name: string;
  zone_slug: string;
  created_by: string;
  title: string;
  goal: string;
  brief: string;
  category: string;
  difficulty: string;
  format: string;
  mode: string;
  quest_type: string;
  status: string;
  capacity: number | null;
  submission_deadline: Date | string;
  voting_deadline: Date | string;
  rewards: string;
  viewer_role: string | null;
  viewer_joined: boolean;
  created_at: Date | string;
  participant_count: number;
  submission_count: number;
}

export interface QuestDetailRow extends QuestRow {
  zone_visibility: string;
  zone_owner_id: string;
  rules: string;
  eligibility: string | null;
  required_skills: string[] | null;
  deliverables: string;
  evidence_criteria: string;
  safety_guidance: string;
  review_deadline: Date | string | null;
  start_at: Date | string | null;
  end_at: Date | string | null;
  vote_mode: string;
  tie_break: string;
  published_at: Date | string | null;
  finalized_at: Date | string | null;
  cancelled_at: Date | string | null;
  cancelled_reason: string | null;
  viewer_voted_submission_id: string | null;
}

export interface TeamRow {
  id: string;
  quest_instance_id: string;
  name: string;
  purpose: string | null;
  leader_id: string;
  leader_name: string | null;
  skills_sought: string[] | null;
  status: string;
  capacity: number | null;
  member_count: number;
  viewer_member: boolean;
  created_at: Date | string;
}

export interface TeamMemberRow {
  team_id: string;
  user_id: string;
  role: string;
  username: string | null;
  display_name: string | null;
}

export interface TeamInvitationRow {
  id: string;
  team_id: string;
  team_name: string;
  status: string;
  created_at: Date | string;
}

export interface SubmissionRow {
  id: string;
  quest_instance_id: string;
  author_id: string;
  team_id: string | null;
  title: string;
  text_content: string | null;
  project_url: string | null;
  evidence: string[] | null;
  contribution: string | null;
  status: string;
  version: number;
  submitted_at: Date | string | null;
  created_at: Date | string;
  author_username: string | null;
  author_name: string | null;
  vote_count: number | null;
  viewer_voted: boolean;
  latest_review_reason: string | null;
}

export interface NoticeRow {
  id: string;
  notice_type: string;
  message: string;
  actor_name: string | null;
  created_at: Date | string;
}

export interface AmendmentRow {
  id: string;
  version: number;
  changes: Record<string, unknown>;
  reason: string;
  actor_name: string | null;
  created_at: Date | string;
}

export interface QuestResultRow {
  id: string;
  quest_instance_id: string;
  ranking: Array<{
    rank: number;
    submissionId: string;
    authorId: string;
    title: string;
    voteCount: number;
  }>;
  outcome: string;
  explanation: string;
  judge_notes: string | null;
  reward_allocation: Record<string, unknown>;
  created_at: Date | string;
}

export interface XpRow {
  id: string;
  amount: number;
  reason: string;
  source_type: string;
  source_id: string | null;
  idempotency_key: string;
  created_at: Date | string;
}

export interface BadgeAwardRow {
  key: string;
  name: string;
  description: string;
  awarded_at: Date | string;
  source_id: string | null;
}

export interface PortfolioRow {
  id: string;
  title: string;
  individual_contribution: string;
  quest_instance_id: string | null;
  submission_id: string | null;
  created_at: Date | string;
}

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

export async function listTeams(questId: string, viewerId: string): Promise<TeamRow[]> {
  const result = await query<TeamRow>(
    `SELECT t.id, t.quest_instance_id, t.name, t.purpose, t.leader_id,
            u.display_name AS leader_name, t.skills_sought, t.status, t.capacity, t.created_at,
            (SELECT COUNT(*)::int FROM team_members tm WHERE tm.team_id = t.id AND tm.left_at IS NULL) AS member_count,
            EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id = t.id AND tm.user_id = $2 AND tm.left_at IS NULL) AS viewer_member
     FROM teams t
     JOIN users u ON u.id = t.leader_id
     WHERE t.quest_instance_id = $1
     ORDER BY t.created_at ASC
     LIMIT 50`,
    [questId, viewerId],
  );
  return result.rows;
}

export async function listTeamMembers(teamIds: string[]): Promise<TeamMemberRow[]> {
  if (teamIds.length === 0) return [];
  const result = await query<TeamMemberRow>(
    `SELECT tm.team_id, tm.user_id, tm.role, u.username, u.display_name
     FROM team_members tm
     JOIN users u ON u.id = tm.user_id
     WHERE tm.team_id = ANY($1::uuid[]) AND tm.left_at IS NULL
     ORDER BY tm.joined_at ASC`,
    [teamIds],
  );
  return result.rows;
}

export async function listPendingTeamInvitations(
  questId: string,
  inviteeId: string,
): Promise<TeamInvitationRow[]> {
  const result = await query<TeamInvitationRow>(
    `SELECT ti.id, ti.team_id, t.name AS team_name, ti.status, ti.created_at
     FROM team_invitations ti
     JOIN teams t ON t.id = ti.team_id
     WHERE t.quest_instance_id = $1 AND ti.invitee_id = $2 AND ti.status = 'pending'
     ORDER BY ti.created_at DESC
     LIMIT 50`,
    [questId, inviteeId],
  );
  return result.rows;
}

/** Locks a team row inside a transaction. */
export async function lockTeam(client: PoolClient, teamId: string) {
  const result = await client.query<{
    id: string;
    quest_instance_id: string;
    name: string;
    capacity: number | null;
    leader_id: string;
  }>(
    "SELECT id, quest_instance_id, name, capacity, leader_id FROM teams WHERE id = $1 FOR UPDATE",
    [teamId],
  );
  return result.rows[0] ?? null;
}

export async function countActiveTeamMembers(client: PoolClient, teamId: string): Promise<number> {
  const result = await client.query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM team_members WHERE team_id = $1 AND left_at IS NULL",
    [teamId],
  );
  return result.rows[0]?.count ?? 0;
}

export async function insertTeam(
  client: PoolClient,
  input: {
    questInstanceId: string;
    name: string;
    purpose?: string;
    leaderId: string;
    skillsSought: string[];
    capacity: number | null;
  },
) {
  const result = await client.query(
    `INSERT INTO teams (quest_instance_id, name, purpose, leader_id, skills_sought, capacity)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING *`,
    [
      input.questInstanceId,
      input.name,
      input.purpose ?? null,
      input.leaderId,
      input.skillsSought,
      input.capacity,
    ],
  );
  return result.rows[0];
}

export async function addTeamMember(
  client: PoolClient,
  input: { teamId: string; userId: string; role: "leader" | "member" },
): Promise<void> {
  await client.query(
    `INSERT INTO team_members (team_id, user_id, role)
     VALUES ($1,$2,$3)
     ON CONFLICT (team_id, user_id)
     DO UPDATE SET left_at = NULL, joined_at = now(), role = EXCLUDED.role`,
    [input.teamId, input.userId, input.role],
  );
}

export async function leaveTeamMember(
  client: PoolClient,
  teamId: string,
  userId: string,
): Promise<void> {
  await client.query(
    "UPDATE team_members SET left_at = now() WHERE team_id = $1 AND user_id = $2 AND left_at IS NULL",
    [teamId, userId],
  );
}

export async function transferTeamLeadership(
  client: PoolClient,
  input: { teamId: string; fromUserId: string; toUserId: string },
): Promise<void> {
  await client.query("UPDATE teams SET leader_id = $2, updated_at = now() WHERE id = $1", [
    input.teamId,
    input.toUserId,
  ]);
  await client.query(
    "UPDATE team_members SET role = 'member' WHERE team_id = $1 AND user_id = $2",
    [input.teamId, input.fromUserId],
  );
  await client.query(
    "UPDATE team_members SET role = 'leader' WHERE team_id = $1 AND user_id = $2",
    [input.teamId, input.toUserId],
  );
}

export async function findActiveTeamMember(
  client: PoolClient,
  teamId: string,
  userId: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    "SELECT EXISTS (SELECT 1 FROM team_members WHERE team_id = $1 AND user_id = $2 AND left_at IS NULL) AS exists",
    [teamId, userId],
  );
  return result.rows[0]?.exists === true;
}

export async function upsertTeamInvitation(
  client: PoolClient,
  input: { teamId: string; inviteeId: string; invitedBy: string },
): Promise<void> {
  await client.query(
    `INSERT INTO team_invitations (team_id, invitee_id, invited_by)
     VALUES ($1,$2,$3)
     ON CONFLICT (team_id, invitee_id)
     DO UPDATE SET status = 'pending', invited_by = EXCLUDED.invited_by, decided_at = NULL, created_at = now()`,
    [input.teamId, input.inviteeId, input.invitedBy],
  );
}

export async function lockTeamInvitation(client: PoolClient, invitationId: string) {
  const result = await client.query<{
    id: string;
    team_id: string;
    invitee_id: string;
    status: string;
  }>("SELECT id, team_id, invitee_id, status FROM team_invitations WHERE id = $1 FOR UPDATE", [
    invitationId,
  ]);
  return result.rows[0] ?? null;
}

export async function decideTeamInvitation(
  client: PoolClient,
  invitationId: string,
  status: "accepted" | "declined",
): Promise<void> {
  await client.query("UPDATE team_invitations SET status = $2, decided_at = now() WHERE id = $1", [
    invitationId,
    status,
  ]);
}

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

export async function getPlatformRole(userId: string): Promise<string | null> {
  const result = await query<{ platform_role: string }>(
    "SELECT platform_role FROM users WHERE id = $1",
    [userId],
  );
  return result.rows[0]?.platform_role ?? null;
}

export async function listUserXp(userId: string, questId?: string): Promise<XpRow[]> {
  const result = questId
    ? await query<XpRow>(
        `SELECT id, amount, reason, source_type, source_id, idempotency_key, created_at
         FROM xp_transactions WHERE user_id = $1 AND source_id = $2
         ORDER BY created_at DESC LIMIT 50`,
        [userId, questId],
      )
    : await query<XpRow>(
        `SELECT id, amount, reason, source_type, source_id, idempotency_key, created_at
         FROM xp_transactions WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 50`,
        [userId],
      );
  return result.rows;
}

export async function getUserXpTotal(userId: string): Promise<number> {
  const result = await query<{ total: number }>(
    "SELECT COALESCE(SUM(amount), 0)::int AS total FROM xp_transactions WHERE user_id = $1",
    [userId],
  );
  return result.rows[0]?.total ?? 0;
}

export async function listUserBadges(userId: string, questId?: string): Promise<BadgeAwardRow[]> {
  const result = questId
    ? await query<BadgeAwardRow>(
        `SELECT b.key, b.name, b.description, ba.awarded_at, ba.source_id
         FROM badge_awards ba JOIN badges b ON b.id = ba.badge_id
         WHERE ba.user_id = $1 AND ba.source_id = $2
         ORDER BY ba.awarded_at DESC LIMIT 30`,
        [userId, questId],
      )
    : await query<BadgeAwardRow>(
        `SELECT b.key, b.name, b.description, ba.awarded_at, ba.source_id
         FROM badge_awards ba JOIN badges b ON b.id = ba.badge_id
         WHERE ba.user_id = $1
         ORDER BY ba.awarded_at DESC LIMIT 30`,
        [userId],
      );
  return result.rows;
}

export async function listUserPortfolio(userId: string, questId?: string): Promise<PortfolioRow[]> {
  const result = questId
    ? await query<PortfolioRow>(
        `SELECT id, title, individual_contribution, quest_instance_id, submission_id, created_at
         FROM portfolio_items WHERE user_id = $1 AND quest_instance_id = $2
         ORDER BY created_at DESC LIMIT 30`,
        [userId, questId],
      )
    : await query<PortfolioRow>(
        `SELECT id, title, individual_contribution, quest_instance_id, submission_id, created_at
         FROM portfolio_items WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 30`,
        [userId],
      );
  return result.rows;
}

export async function findMemberRole(
  client: PoolClient,
  zoneId: string,
  userId: string,
): Promise<string | null> {
  const result = await client.query<{ role: string }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0]?.role ?? null;
}

export interface AssetLinkRow {
  parent_id: string;
  asset_id: string;
  provider_public_id: string;
}

export async function listProblemAssets(problemIds: string[]): Promise<AssetLinkRow[]> {
  if (problemIds.length === 0) return [];
  const result = await query<AssetLinkRow>(
    `SELECT pa.problem_id AS parent_id, ua.id AS asset_id, ua.provider_public_id
     FROM problem_assets pa
     JOIN uploaded_assets ua ON ua.id = pa.uploaded_asset_id
     WHERE pa.problem_id = ANY($1::uuid[]) AND ua.status = 'completed'
     ORDER BY pa.position ASC`,
    [problemIds],
  );
  return result.rows;
}

export async function listSubmissionAssets(submissionIds: string[]): Promise<AssetLinkRow[]> {
  if (submissionIds.length === 0) return [];
  const result = await query<AssetLinkRow>(
    `SELECT sa.submission_id AS parent_id, ua.id AS asset_id, ua.provider_public_id
     FROM submission_assets sa
     JOIN uploaded_assets ua ON ua.id = sa.uploaded_asset_id
     WHERE sa.submission_id = ANY($1::uuid[]) AND ua.status = 'completed'
     ORDER BY sa.position ASC`,
    [submissionIds],
  );
  return result.rows;
}
