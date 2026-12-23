import "server-only";
import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { enqueueOutbox, writeAudit } from "@/modules/shared/events";
import { isQuestJoinable, type QuestStatus } from "@/modules/quests/policy";
import * as repository from "@/modules/quests/repository";
import {
  createTeamSchema,
  teamActionSchema,
  teamInvitationActionSchema,
  teamInvitationSchema,
  teamTransferSchema,
} from "@/modules/quests/schema";
import { UUID_PATTERN, invalidInput, enforceRateLimit, assertSafeContent } from "./shared";

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------

export async function requireQuestParticipant(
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
