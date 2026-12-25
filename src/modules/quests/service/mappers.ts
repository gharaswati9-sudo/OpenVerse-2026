import "server-only";
import { buildAssetDeliveryUrl } from "@/lib/storage/urls";
import {
  PROBLEM_STATUS_LABELS,
  QUEST_STATUS_LABELS,
  canManageQuestRole,
  type ProblemStatus,
  type QuestStatus,
} from "@/modules/quests/policy";
import * as repository from "@/modules/quests/repository";
import type {
  AmendmentRow,
  BadgeAwardRow,
  NoticeRow,
  PortfolioRow,
  ProblemRow,
  QuestResultRow,
  QuestRow,
  SubmissionRow,
  XpRow,
} from "@/modules/quests/repository";
import { toIso } from "./shared";
import type {
  ProblemCommentView,
  ProblemHistoryView,
  AssetView,
  ProblemView,
  QuestSummary,
  SubmissionView,
  NoticeView,
  AmendmentView,
  ResultAdjustmentView,
  QuestResultView,
  XpView,
  BadgeView,
  PortfolioView,
} from "./types";

export function toAssetViews(
  rows: Array<{ asset_id: string; provider_public_id: string }>,
  cloudName: string | null,
): AssetView[] {
  if (!cloudName) return [];
  return rows.map((row) => ({
    assetId: row.asset_id,
    url: buildAssetDeliveryUrl(cloudName, row.provider_public_id, 1200, 800),
  }));
}

export function toProblemView(
  row: ProblemRow,
  viewerId: string,
  comments: ProblemCommentView[],
  history: ProblemHistoryView[],
  attachments: AssetView[],
): ProblemView {
  return {
    id: row.id,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    createdBy: row.created_by,
    title: row.title,
    context: row.context,
    category: row.category,
    desiredOutcome: row.desired_outcome,
    safetyConsiderations: row.safety_considerations,
    areaLabel: row.area_label,
    status: row.status,
    statusLabel: PROBLEM_STATUS_LABELS[row.status as ProblemStatus] ?? row.status,
    createdAt: toIso(row.created_at) ?? "",
    isAuthor: row.created_by === viewerId,
    viewerRole: row.viewer_role,
    viewerCanManage: canManageQuestRole(row.viewer_role),
    viewerSupported: row.viewer_supported === true,
    supportCount: Number(row.support_count ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    comments,
    history,
    attachments,
  };
}

export function toQuestSummary(row: QuestRow): QuestSummary {
  return {
    id: row.id,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    createdBy: row.created_by,
    title: row.title,
    goal: row.goal,
    brief: row.brief,
    category: row.category,
    difficulty: row.difficulty,
    format: row.format,
    mode: row.mode,
    questType: row.quest_type,
    status: row.status,
    statusLabel: QUEST_STATUS_LABELS[row.status as QuestStatus] ?? row.status,
    capacity: row.capacity === null ? null : Number(row.capacity),
    submissionDeadline: toIso(row.submission_deadline) ?? "",
    votingDeadline: toIso(row.voting_deadline) ?? "",
    rewards: row.rewards,
    createdAt: toIso(row.created_at) ?? "",
    participantCount: Number(row.participant_count ?? 0),
    submissionCount: Number(row.submission_count ?? 0),
    viewerRole: row.viewer_role,
    viewerJoined: row.viewer_joined === true,
    viewerCanManage: canManageQuestRole(row.viewer_role),
  };
}

export function toNoticeView(row: NoticeRow): NoticeView {
  return {
    id: row.id,
    noticeType: row.notice_type,
    message: row.message,
    actorName: row.actor_name,
    createdAt: toIso(row.created_at) ?? "",
  };
}

export function toAmendmentView(row: AmendmentRow): AmendmentView {
  return {
    id: row.id,
    version: row.version,
    changes: row.changes ?? {},
    reason: row.reason,
    actorName: row.actor_name,
    createdAt: toIso(row.created_at) ?? "",
  };
}

export function toXpView(row: XpRow): XpView {
  return {
    id: row.id,
    amount: Number(row.amount),
    reason: row.reason,
    sourceType: row.source_type,
    sourceId: row.source_id,
    createdAt: toIso(row.created_at) ?? "",
  };
}

export function toBadgeView(row: BadgeAwardRow): BadgeView {
  return {
    key: row.key,
    name: row.name,
    description: row.description,
    awardedAt: toIso(row.awarded_at) ?? "",
  };
}

export function toPortfolioView(row: PortfolioRow): PortfolioView {
  return {
    id: row.id,
    title: row.title,
    individualContribution: row.individual_contribution,
    createdAt: toIso(row.created_at) ?? "",
  };
}

export function toResultView(
  row: QuestResultRow,
  adjustments: ResultAdjustmentView[] = [],
): QuestResultView {
  return {
    ranking: Array.isArray(row.ranking) ? row.ranking : [],
    outcome: row.outcome,
    explanation: row.explanation,
    rewardAllocation: row.reward_allocation ?? {},
    createdAt: toIso(row.created_at) ?? "",
    adjustments,
  };
}

export function toAdjustmentView(row: repository.ResultAdjustmentRow): ResultAdjustmentView {
  return {
    id: row.id,
    actorName: row.actor_name,
    actorUsername: row.actor_username,
    reason: row.reason,
    changes: row.changes ?? {},
    createdAt: toIso(row.created_at) ?? "",
  };
}

function normalizeEvidence(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string") return [item];
    if (item && typeof item === "object") {
      const record = item as { value?: unknown; url?: unknown };
      if (typeof record.value === "string") return [record.value];
      if (typeof record.url === "string") return [record.url];
    }
    return [];
  });
}

export function toSubmissionView(
  row: SubmissionRow,
  viewerId: string,
  attachments: AssetView[],
): SubmissionView {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name ?? row.author_username ?? "Zonbify member",
    authorUsername: row.author_username,
    isOwn: row.author_id === viewerId,
    teamId: row.team_id,
    title: row.title,
    textContent: row.text_content,
    projectUrl: row.project_url,
    evidence: normalizeEvidence(row.evidence),
    contribution: row.contribution,
    status: row.status,
    submittedAt: toIso(row.submitted_at),
    createdAt: toIso(row.created_at) ?? "",
    voteCount:
      row.vote_count === null || row.vote_count === undefined ? null : Number(row.vote_count),
    viewerVoted: row.viewer_voted === true,
    latestReviewReason: row.latest_review_reason,
    attachments,
  };
}
