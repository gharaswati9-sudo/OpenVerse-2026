import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { TeamRow, TeamMemberRow, TeamInvitationRow } from "./types";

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
