import "server-only";

export const QUEST_COMPLETION_XP = 100;

export const PROBLEM_STATUSES = [
  "submitted",
  "under_review",
  "accepted",
  "converted",
  "duplicate",
  "deferred",
  "declined",
] as const;
export type ProblemStatus = (typeof PROBLEM_STATUSES)[number];

export const PROBLEM_STATUS_LABELS: Record<ProblemStatus, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  accepted: "Accepted",
  converted: "Converted to quest",
  duplicate: "Duplicate",
  deferred: "Deferred",
  declined: "Declined",
};

const PROBLEM_TRANSITIONS: Record<ProblemStatus, readonly ProblemStatus[]> = {
  submitted: ["under_review", "accepted", "duplicate", "deferred", "declined"],
  under_review: ["accepted", "duplicate", "deferred", "declined"],
  accepted: ["converted", "duplicate", "deferred", "declined"],
  converted: [],
  duplicate: [],
  deferred: ["under_review", "accepted", "declined"],
  declined: [],
};

export const QUEST_STATUSES = [
  "draft",
  "scheduled",
  "published",
  "open",
  "in_progress",
  "submissions_closed",
  "review",
  "voting",
  "finalized",
  "archived",
  "cancelled",
] as const;
export type QuestStatus = (typeof QUEST_STATUSES)[number];

export const QUEST_STATUS_LABELS: Record<QuestStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
  open: "Open",
  in_progress: "In progress",
  submissions_closed: "Submissions closed",
  review: "In review",
  voting: "Voting open",
  finalized: "Finalized",
  archived: "Archived",
  cancelled: "Cancelled",
};

const QUEST_TRANSITIONS: Record<QuestStatus, readonly QuestStatus[]> = {
  draft: ["scheduled", "published", "cancelled"],
  scheduled: ["published", "open", "cancelled"],
  published: ["open", "cancelled"],
  open: ["in_progress", "submissions_closed", "cancelled"],
  in_progress: ["submissions_closed", "cancelled"],
  submissions_closed: ["review", "cancelled"],
  review: ["voting", "cancelled"],
  voting: ["finalized", "cancelled"],
  finalized: ["archived"],
  archived: [],
  cancelled: [],
};

export const SUBMISSION_STATUSES = [
  "draft",
  "submitted",
  "needs_changes",
  "approved",
  "rejected",
  "withdrawn",
  "hidden",
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const REVIEW_DECISIONS = ["needs_changes", "approved", "rejected", "hidden"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

const REVIEW_TRANSITIONS: Record<SubmissionStatus, readonly ReviewDecision[]> = {
  draft: [],
  submitted: ["needs_changes", "approved", "rejected", "hidden"],
  needs_changes: ["approved", "rejected", "hidden"],
  approved: ["hidden"],
  rejected: ["hidden"],
  withdrawn: [],
  hidden: [],
};

const AUTHOR_EDITABLE: readonly SubmissionStatus[] = ["draft", "submitted", "needs_changes"];

export const UNSAFE_PROBLEM_TERMS = [
  "trespass",
  "trespassing",
  "dangerous stunt",
  "unqualified electrical",
  "structural repair",
  "harassment",
  "stalking",
  "vigilante",
  "weapon",
  "unauthorized public infrastructure",
] as const;

export function containsUnsafeInstruction(text: string): boolean {
  const normalized = text.toLowerCase();
  return UNSAFE_PROBLEM_TERMS.some((term) => normalized.includes(term));
}

export function isProblemStatusTransitionAllowed(from: ProblemStatus, to: ProblemStatus): boolean {
  return PROBLEM_TRANSITIONS[from].includes(to);
}

const CONVERTIBLE_PROBLEM_STATUSES: readonly ProblemStatus[] = [
  "submitted",
  "under_review",
  "accepted",
  "deferred",
];

export function isProblemConvertible(status: ProblemStatus): boolean {
  return CONVERTIBLE_PROBLEM_STATUSES.includes(status);
}

export function canManageQuestRole(role: string | null | undefined): boolean {
  return role === "owner" || role === "leader" || role === "moderator";
}

export function questTransitionAllowed(from: QuestStatus, to: QuestStatus): boolean {
  return QUEST_TRANSITIONS[from].includes(to);
}

export function questTransitionsFrom(status: QuestStatus): QuestStatus[] {
  return [...QUEST_TRANSITIONS[status]];
}

/** Rules and rewards are locked after publication except through a versioned amendment. */
export function isQuestAmendmentAllowed(status: QuestStatus): boolean {
  return (
    status === "published" ||
    status === "open" ||
    status === "in_progress" ||
    status === "submissions_closed" ||
    status === "review" ||
    status === "voting"
  );
}

export function isQuestJoinable(
  status: QuestStatus,
  submissionDeadline: Date | string,
  now: Date = new Date(),
): boolean {
  if (status !== "published" && status !== "open" && status !== "in_progress") return false;
  return new Date(submissionDeadline).getTime() > now.getTime();
}

export function isSubmissionOpen(
  status: QuestStatus,
  submissionDeadline: Date | string,
  now: Date = new Date(),
): boolean {
  if (status !== "open" && status !== "in_progress") return false;
  return new Date(submissionDeadline).getTime() > now.getTime();
}

export function isSubmissionReviewAllowed(from: SubmissionStatus, to: ReviewDecision): boolean {
  return REVIEW_TRANSITIONS[from].includes(to);
}

export function isSubmissionAuthorEditAllowed(status: SubmissionStatus): boolean {
  return AUTHOR_EDITABLE.includes(status);
}

export function isVotingOpen(
  status: QuestStatus,
  votingDeadline: Date | string,
  now: Date = new Date(),
): boolean {
  if (status !== "voting") return false;
  return new Date(votingDeadline).getTime() > now.getTime();
}

export function isFinalizationReady(
  status: QuestStatus,
  votingDeadline: Date | string,
  now: Date = new Date(),
): boolean {
  if (status !== "voting") return false;
  return new Date(votingDeadline).getTime() <= now.getTime();
}

export interface RankableSubmission {
  submissionId: string;
  voteCount: number;
  submittedAt: Date | string | null;
}

/**
 * Deterministic ranking: higher community vote count first, then the earliest
 * final submission. The id is the final stable tie-break. Judge scores are not
 * stored in the MVP, so the locked policy is earliest-submission.
 */
export function compareRankableSubmissions(a: RankableSubmission, b: RankableSubmission): number {
  if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
  const aTime = a.submittedAt ? new Date(a.submittedAt).getTime() : Number.MAX_SAFE_INTEGER;
  const bTime = b.submittedAt ? new Date(b.submittedAt).getTime() : Number.MAX_SAFE_INTEGER;
  if (aTime !== bTime) return aTime - bTime;
  return a.submissionId.localeCompare(b.submissionId);
}

export type VoteMode = "none" | "community" | "hybrid";

export const HYBRID_COMMUNITY_WEIGHT = 0.6;
export const HYBRID_JUDGE_WEIGHT = 0.4;

export interface FinalizeCandidate extends RankableSubmission {
  approvedAt?: Date | string | null;
}

function timeValue(value: Date | string | null | undefined): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
}

/**
 * Deterministic ranking per quest vote mode:
 * - community: community votes first, then earliest final submission.
 * - none (judge-only): approved submissions only, ordered by earliest final submission.
 * - hybrid: 60% normalized community votes + 40% judge approval order (earliest approval ranks higher).
 * The submission id is always the final stable tie-break.
 */
export function rankSubmissionsForMode<T extends FinalizeCandidate>(
  mode: VoteMode,
  rows: T[],
): T[] {
  const copy = [...rows];
  if (mode === "none") {
    return copy.sort((a, b) => {
      const aTime = timeValue(a.submittedAt);
      const bTime = timeValue(b.submittedAt);
      if (aTime !== bTime) return aTime - bTime;
      return a.submissionId.localeCompare(b.submissionId);
    });
  }
  if (mode === "community") {
    return copy.sort(compareRankableSubmissions);
  }
  const maxVotes = copy.reduce((max, row) => Math.max(max, row.voteCount), 0);
  const byApproval = [...copy].sort((a, b) => {
    const aTime = timeValue(a.approvedAt);
    const bTime = timeValue(b.approvedAt);
    if (aTime !== bTime) return aTime - bTime;
    return a.submissionId.localeCompare(b.submissionId);
  });
  const judgeRank = new Map<string, number>();
  byApproval.forEach((row, index) => judgeRank.set(row.submissionId, index + 1));
  const count = Math.max(1, copy.length);
  const scores = new Map<string, number>();
  for (const row of copy) {
    const community = maxVotes > 0 ? row.voteCount / maxVotes : 0;
    const rank = judgeRank.get(row.submissionId) ?? count;
    const judge = (count - rank + 1) / count;
    scores.set(row.submissionId, HYBRID_COMMUNITY_WEIGHT * community + HYBRID_JUDGE_WEIGHT * judge);
  }
  return copy.sort((a, b) => {
    const diff = (scores.get(b.submissionId) ?? 0) - (scores.get(a.submissionId) ?? 0);
    if (Math.abs(diff) > 1e-9) return diff;
    return compareRankableSubmissions(a, b);
  });
}

export function finalizationExplanation(mode: VoteMode, hasRanking: boolean): string {
  if (!hasRanking) return "No approved submissions were available at finalization.";
  if (mode === "none") {
    return "Judge-only quest: ranking uses approved submissions, then earliest final submission.";
  }
  if (mode === "hybrid") {
    return "Hybrid ranking uses 60% community vote weight and 40% judge approval order, then earliest final submission.";
  }
  return "Ranking uses approved submissions, community vote count, then earliest final submission.";
}

export function questXpIdempotencyKey(questInstanceId: string, authorId: string): string {
  return `quest:${questInstanceId}:completion:${authorId}`;
}

export function questBadgeIdempotencyKey(
  questInstanceId: string,
  badgeKey: string,
  userId: string,
): string {
  return `quest:${questInstanceId}:badge:${badgeKey}:${userId}`;
}
