import { z } from "zod";
import { PROBLEM_STATUSES, QUEST_STATUSES } from "@/modules/quests/policy";

const trimmedText = (min: number, max: number) => z.string().trim().min(min).max(max);

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().trim().max(max).optional(),
  );

export const createProblemSchema = z.object({
  zoneId: z.string().uuid(),
  title: trimmedText(3, 120),
  context: trimmedText(20, 5000),
  category: trimmedText(2, 40),
  desiredOutcome: trimmedText(10, 1000),
  safetyConsiderations: optionalTrimmed(1000),
  areaLabel: optionalTrimmed(80),
});

export const problemCommentSchema = z.object({
  body: trimmedText(1, 2000),
});

export const questCommentSchema = z.object({
  body: trimmedText(1, 2000),
});

export const problemStatusSchema = z.object({
  status: z.enum(PROBLEM_STATUSES),
  reason: trimmedText(3, 500),
});

export const createQuestSchema = z
  .object({
    zoneId: z.string().uuid(),
    problemId: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().uuid().optional(),
    ),
    title: trimmedText(3, 120),
    goal: trimmedText(10, 1000),
    brief: trimmedText(20, 5000),
    category: trimmedText(2, 40),
    difficulty: z.enum(["beginner", "open", "advanced"]).default("open"),
    rules: trimmedText(10, 3000),
    eligibility: optionalTrimmed(1000),
    format: z.enum(["individual", "team", "either"]).default("either"),
    mode: z.enum(["online", "offline", "hybrid"]).default("hybrid"),
    voteMode: z.enum(["none", "community", "hybrid"]).default("community"),
    questType: z.enum(["Invent", "Explore", "Impact", "Experiment", "Mystery"]).default("Impact"),
    capacity: z.preprocess(
      (value) => (value === "" || value === null || value === undefined ? null : value),
      z.coerce.number().int().min(1).max(5000).nullable(),
    ),
    requiredSkills: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    deliverables: trimmedText(10, 3000),
    evidenceCriteria: trimmedText(10, 3000),
    safetyGuidance: trimmedText(10, 3000),
    rewards: trimmedText(3, 500).default("Digital recognition"),
    startAt: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().datetime().optional(),
    ),
    endAt: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().datetime().optional(),
    ),
    reviewDeadline: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().datetime().optional(),
    ),
    submissionDeadline: z.string().datetime(),
    votingDeadline: z.string().datetime(),
  })
  .refine((value) => new Date(value.submissionDeadline) < new Date(value.votingDeadline), {
    path: ["votingDeadline"],
    message: "Voting must close after submissions close.",
  })
  .refine(
    (value) => !value.startAt || !value.endAt || new Date(value.startAt) < new Date(value.endAt),
    {
      path: ["endAt"],
      message: "The end date must be after the start date.",
    },
  );

export const transitionQuestSchema = z.object({
  status: z.enum(QUEST_STATUSES),
  reason: z.string().trim().max(500).optional(),
});

export const amendQuestSchema = z
  .object({
    reason: trimmedText(3, 500),
    rules: z.preprocess(
      (value) => (value === "" ? undefined : value),
      trimmedText(10, 3000).optional(),
    ),
    rewards: z.preprocess(
      (value) => (value === "" ? undefined : value),
      trimmedText(3, 500).optional(),
    ),
    submissionDeadline: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().datetime().optional(),
    ),
    votingDeadline: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().datetime().optional(),
    ),
  })
  .refine(
    (value) =>
      value.rules !== undefined ||
      value.rewards !== undefined ||
      value.submissionDeadline !== undefined ||
      value.votingDeadline !== undefined,
    { message: "Change at least one locked field." },
  );

export const joinQuestSchema = z.object({
  action: z.enum(["join", "leave"]).default("join"),
});

export const submitEvidenceSchema = z.object({
  questInstanceId: z.string().uuid(),
  teamId: z.preprocess((value) => (value === "" ? undefined : value), z.string().uuid().optional()),
  title: trimmedText(3, 120),
  textContent: optionalTrimmed(10000),
  projectUrl: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().url().startsWith("https://").optional(),
  ),
  evidence: z
    .union([z.array(z.string().trim().min(1).max(500)), z.string()])
    .transform((value) =>
      Array.isArray(value)
        ? value
        : value
            .split("\n")
            .map((item) => item.trim())
            .filter(Boolean),
    )
    .pipe(z.array(z.string().trim().min(1).max(500)).max(20)),
  contribution: optionalTrimmed(2000),
});

export const reviewSubmissionSchema = z
  .object({
    decision: z.enum(["needs_changes", "approved", "rejected", "hidden"]),
    reason: optionalTrimmed(500),
  })
  .refine(
    (value) =>
      value.decision === "approved" || (value.reason !== undefined && value.reason.length >= 3),
    { path: ["reason"], message: "Add a short reason for this decision." },
  );

export const castVoteSchema = z.object({
  submissionId: z.string().uuid(),
});

export const createTeamSchema = z.object({
  questInstanceId: z.string().uuid(),
  name: trimmedText(2, 80),
  purpose: optionalTrimmed(500),
  capacity: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? null : value),
    z.coerce.number().int().min(1).max(100).nullable(),
  ),
  skillsSought: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});

export const teamActionSchema = z.object({
  action: z.enum(["join", "leave"]),
});

export const teamInvitationSchema = z.object({
  inviteeId: z.string().uuid(),
});

export const teamInvitationActionSchema = z.object({
  action: z.enum(["accept", "decline"]),
});

export const teamTransferSchema = z.object({
  toUserId: z.string().uuid(),
});

export const adjustResultSchema = z.object({
  reason: trimmedText(3, 500),
  changes: z.record(z.string(), z.unknown()).default({}),
});

export const questListQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
