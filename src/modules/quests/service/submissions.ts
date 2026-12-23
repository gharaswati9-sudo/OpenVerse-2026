import "server-only";
import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { enqueueOutbox, writeAudit } from "@/modules/shared/events";
import {
  canManageQuestRole,
  isSubmissionAuthorEditAllowed,
  isSubmissionOpen,
  isSubmissionReviewAllowed,
  type QuestStatus,
  type SubmissionStatus,
} from "@/modules/quests/policy";
import * as repository from "@/modules/quests/repository";
import { reviewSubmissionSchema, submitEvidenceSchema } from "@/modules/quests/schema";
import { UUID_PATTERN, invalidInput, enforceRateLimit, assertSafeContent } from "./shared";
import { requireQuestParticipant } from "./teams";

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
