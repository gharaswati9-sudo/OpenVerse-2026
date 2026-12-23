import { describe, expect, it } from "vitest";
import {
  canManageQuestRole,
  compareRankableSubmissions,
  containsUnsafeInstruction,
  finalizationExplanation,
  isFinalizationReady,
  isProblemConvertible,
  isProblemStatusTransitionAllowed,
  isQuestAmendmentAllowed,
  isQuestJoinable,
  isSubmissionAuthorEditAllowed,
  isSubmissionOpen,
  isSubmissionReviewAllowed,
  isVotingOpen,
  questBadgeIdempotencyKey,
  questTransitionAllowed,
  questTransitionsFrom,
  questXpIdempotencyKey,
  rankSubmissionsForMode,
} from "@/modules/quests/policy";

describe("problem board policy", () => {
  it("blocks prohibited unsafe problem instructions", () => {
    expect(containsUnsafeInstruction("Plan an unauthorized public infrastructure repair")).toBe(
      true,
    );
    expect(containsUnsafeInstruction("Collect litter and publish a local map")).toBe(false);
  });

  it("allows only valid problem transitions and keeps terminal states closed", () => {
    expect(isProblemStatusTransitionAllowed("submitted", "under_review")).toBe(true);
    expect(isProblemStatusTransitionAllowed("under_review", "accepted")).toBe(true);
    expect(isProblemStatusTransitionAllowed("accepted", "converted")).toBe(true);
    expect(isProblemStatusTransitionAllowed("converted", "declined")).toBe(false);
    expect(isProblemStatusTransitionAllowed("declined", "accepted")).toBe(false);
    expect(isProblemStatusTransitionAllowed("accepted", "submitted")).toBe(false);
    expect(isProblemStatusTransitionAllowed("deferred", "under_review")).toBe(true);
  });

  it("converts only active problems into quests", () => {
    expect(isProblemConvertible("submitted")).toBe(true);
    expect(isProblemConvertible("accepted")).toBe(true);
    expect(isProblemConvertible("converted")).toBe(false);
    expect(isProblemConvertible("declined")).toBe(false);
    expect(isProblemConvertible("duplicate")).toBe(false);
  });
});

describe("quest lifecycle policy", () => {
  it("enforces the published quest lifecycle", () => {
    expect(questTransitionAllowed("draft", "published")).toBe(true);
    expect(questTransitionAllowed("draft", "scheduled")).toBe(true);
    expect(questTransitionAllowed("scheduled", "open")).toBe(true);
    expect(questTransitionAllowed("published", "open")).toBe(true);
    expect(questTransitionAllowed("open", "in_progress")).toBe(true);
    expect(questTransitionAllowed("open", "draft")).toBe(false);
    expect(questTransitionAllowed("voting", "finalized")).toBe(true);
    expect(questTransitionAllowed("finalized", "archived")).toBe(true);
    expect(questTransitionAllowed("cancelled", "open")).toBe(false);
    expect(questTransitionsFrom("open")).toContain("submissions_closed");
  });

  it("locks rules after publication except through versioned amendments", () => {
    expect(isQuestAmendmentAllowed("draft")).toBe(false);
    expect(isQuestAmendmentAllowed("scheduled")).toBe(false);
    expect(isQuestAmendmentAllowed("published")).toBe(true);
    expect(isQuestAmendmentAllowed("open")).toBe(true);
    expect(isQuestAmendmentAllowed("voting")).toBe(true);
    expect(isQuestAmendmentAllowed("finalized")).toBe(false);
    expect(isQuestAmendmentAllowed("cancelled")).toBe(false);
  });

  it("closes joining and submission at the configured deadline", () => {
    const now = new Date("2026-12-30T10:00:00Z");
    const future = "2026-12-31T10:00:00Z";
    const past = "2026-12-29T10:00:00Z";
    expect(isQuestJoinable("open", future, now)).toBe(true);
    expect(isQuestJoinable("published", future, now)).toBe(true);
    expect(isQuestJoinable("open", past, now)).toBe(false);
    expect(isQuestJoinable("voting", future, now)).toBe(false);
    expect(isSubmissionOpen("in_progress", future, now)).toBe(true);
    expect(isSubmissionOpen("open", past, now)).toBe(false);
    expect(isSubmissionOpen("review", future, now)).toBe(false);
  });

  it("only opens voting and finalization in the right windows", () => {
    const now = new Date("2026-12-30T10:00:00Z");
    expect(isVotingOpen("voting", "2026-12-31T10:00:00Z", now)).toBe(true);
    expect(isVotingOpen("voting", "2026-12-29T10:00:00Z", now)).toBe(false);
    expect(isVotingOpen("review", "2026-12-31T10:00:00Z", now)).toBe(false);
    expect(isFinalizationReady("voting", "2026-12-30T10:00:00Z", now)).toBe(true);
    expect(isFinalizationReady("voting", "2026-12-31T10:00:00Z", now)).toBe(false);
    expect(isFinalizationReady("open", "2026-12-29T10:00:00Z", now)).toBe(false);
  });

  it("limits quest management to authorized Zone roles", () => {
    expect(canManageQuestRole("owner")).toBe(true);
    expect(canManageQuestRole("leader")).toBe(true);
    expect(canManageQuestRole("moderator")).toBe(true);
    expect(canManageQuestRole("member")).toBe(false);
    expect(canManageQuestRole(null)).toBe(false);
  });
});

describe("submission, voting and finalization policy", () => {
  it("allows only review decisions from valid submission states", () => {
    expect(isSubmissionReviewAllowed("submitted", "approved")).toBe(true);
    expect(isSubmissionReviewAllowed("submitted", "needs_changes")).toBe(true);
    expect(isSubmissionReviewAllowed("needs_changes", "approved")).toBe(true);
    expect(isSubmissionReviewAllowed("approved", "hidden")).toBe(true);
    expect(isSubmissionReviewAllowed("approved", "rejected")).toBe(false);
    expect(isSubmissionReviewAllowed("withdrawn", "approved")).toBe(false);
    expect(isSubmissionReviewAllowed("hidden", "approved")).toBe(false);
  });

  it("lets authors edit only while the submission is not final", () => {
    expect(isSubmissionAuthorEditAllowed("draft")).toBe(true);
    expect(isSubmissionAuthorEditAllowed("submitted")).toBe(true);
    expect(isSubmissionAuthorEditAllowed("needs_changes")).toBe(true);
    expect(isSubmissionAuthorEditAllowed("approved")).toBe(false);
    expect(isSubmissionAuthorEditAllowed("rejected")).toBe(false);
    expect(isSubmissionAuthorEditAllowed("withdrawn")).toBe(false);
    expect(isSubmissionAuthorEditAllowed("hidden")).toBe(false);
  });

  it("ranks by votes, then earliest final submission, then id", () => {
    const rows = [
      { submissionId: "b", voteCount: 2, submittedAt: "2026-12-02T10:00:00Z" },
      { submissionId: "a", voteCount: 2, submittedAt: "2026-12-01T10:00:00Z" },
      { submissionId: "c", voteCount: 3, submittedAt: "2026-12-03T10:00:00Z" },
      { submissionId: "d", voteCount: 2, submittedAt: "2026-12-01T10:00:00Z" },
    ];
    const sorted = [...rows].sort(compareRankableSubmissions);
    expect(sorted.map((row) => row.submissionId)).toEqual(["c", "a", "d", "b"]);
  });

  it("ranks by vote mode: community, judge-only and hybrid weighted", () => {
    const rows = [
      {
        submissionId: "late",
        voteCount: 2,
        submittedAt: "2026-12-03T10:00:00Z",
        approvedAt: "2026-12-05T09:00:00Z",
      },
      {
        submissionId: "early",
        voteCount: 1,
        submittedAt: "2026-12-01T10:00:00Z",
        approvedAt: "2026-12-04T09:00:00Z",
      },
      {
        submissionId: "mid",
        voteCount: 0,
        submittedAt: "2026-12-02T10:00:00Z",
        approvedAt: "2026-12-04T12:00:00Z",
      },
    ];
    expect(rankSubmissionsForMode("community", rows).map((r) => r.submissionId)).toEqual([
      "late",
      "early",
      "mid",
    ]);
    // Judge-only ignores votes and orders by earliest final submission.
    expect(rankSubmissionsForMode("none", rows).map((r) => r.submissionId)).toEqual([
      "early",
      "mid",
      "late",
    ]);
    // Hybrid: late = 0.6*1 + 0.4*(1/3) = 0.733; early = 0.6*0.5 + 0.4*(2/3) = 0.567; mid = 0.4*(3/3)=0.4.
    expect(rankSubmissionsForMode("hybrid", rows).map((r) => r.submissionId)).toEqual([
      "late",
      "early",
      "mid",
    ]);
    // Judge approval weight can flip a near tie: 2 votes vs 0 votes with approval rank 1 vs 2.
    const close = [
      {
        submissionId: "popular",
        voteCount: 2,
        submittedAt: "2026-12-03T10:00:00Z",
        approvedAt: "2026-12-05T09:00:00Z",
      },
      {
        submissionId: "judged",
        voteCount: 1,
        submittedAt: "2026-12-01T10:00:00Z",
        approvedAt: "2026-12-04T09:00:00Z",
      },
    ];
    // popular: 0.6*1 + 0.4*0.5 = 0.8; judged: 0.6*0.5 + 0.4*1 = 0.7.
    expect(rankSubmissionsForMode("hybrid", close).map((r) => r.submissionId)).toEqual([
      "popular",
      "judged",
    ]);
    expect(finalizationExplanation("community", true)).toContain("community vote count");
    expect(finalizationExplanation("none", true)).toContain("Judge-only quest");
    expect(finalizationExplanation("hybrid", true)).toContain("60% community vote weight");
    expect(finalizationExplanation("hybrid", false)).toContain("No approved submissions");
  });

  it("builds deterministic idempotency keys", () => {
    const xp = questXpIdempotencyKey("quest-1", "user-1");
    expect(xp).toBe("quest:quest-1:completion:user-1");
    expect(questXpIdempotencyKey("quest-1", "user-2")).not.toBe(xp);
    expect(questBadgeIdempotencyKey("quest-1", "quest_completed", "user-1")).toBe(
      "quest:quest-1:badge:quest_completed:user-1",
    );
  });
});
