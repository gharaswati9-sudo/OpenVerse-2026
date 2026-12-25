import "server-only";
import type { QuestStatus } from "@/modules/quests/policy";
import type { QuestResultRow } from "@/modules/quests/repository";

export interface ProblemCommentView {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ProblemHistoryView {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  reason: string;
  actorName: string | null;
  createdAt: string;
}

export interface AssetView {
  assetId: string;
  url: string;
}

export interface ProblemView {
  id: string;
  zoneId: string;
  zoneName: string;
  zoneSlug: string;
  createdBy: string;
  title: string;
  context: string;
  category: string;
  desiredOutcome: string;
  safetyConsiderations: string | null;
  areaLabel: string | null;
  status: string;
  statusLabel: string;
  createdAt: string;
  isAuthor: boolean;
  viewerRole: string | null;
  viewerCanManage: boolean;
  viewerSupported: boolean;
  supportCount: number;
  commentCount: number;
  comments: ProblemCommentView[];
  history: ProblemHistoryView[];
  attachments: AssetView[];
}

export interface ProblemListResult {
  items: ProblemView[];
  nextCursor: string | null;
}

export interface QuestSummary {
  id: string;
  zoneId: string;
  zoneName: string;
  zoneSlug: string;
  createdBy: string;
  title: string;
  goal: string;
  brief: string;
  category: string;
  difficulty: string;
  format: string;
  mode: string;
  questType: string;
  status: string;
  statusLabel: string;
  capacity: number | null;
  submissionDeadline: string;
  votingDeadline: string;
  rewards: string;
  createdAt: string;
  participantCount: number;
  submissionCount: number;
  viewerRole: string | null;
  viewerJoined: boolean;
  viewerCanManage: boolean;
}

export interface QuestListResult {
  items: QuestSummary[];
  nextCursor: string | null;
}

export interface QuestCommentView {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface QuestDetail extends QuestSummary {
  viewerIsAdmin: boolean;
  viewerInZone: boolean;
  comments: QuestCommentView[];
  rules: string;
  eligibility: string | null;
  requiredSkills: string[];
  deliverables: string;
  evidenceCriteria: string;
  safetyGuidance: string;
  reviewDeadline: string | null;
  startAt: string | null;
  endAt: string | null;
  voteMode: string;
  tieBreak: string;
  publishedAt: string | null;
  finalizedAt: string | null;
  cancelledReason: string | null;
  viewerVotedSubmissionId: string | null;
  transitions: QuestStatus[];
  isJoinable: boolean;
  isSubmitOpen: boolean;
  isVotingOpen: boolean;
  isFinalizeReady: boolean;
  amendmentAllowed: boolean;
  participants: Array<{ userId: string; username: string | null; displayName: string | null }>;
  teams: TeamView[];
  invitations: TeamInvitationView[];
  submissions: SubmissionView[];
  notices: NoticeView[];
  amendments: AmendmentView[];
  result: QuestResultView | null;
  viewerXp: XpView[];
  viewerBadges: BadgeView[];
  viewerPortfolio: PortfolioView[];
}

export interface TeamMemberView {
  userId: string;
  username: string | null;
  displayName: string | null;
  role: string;
}

export interface TeamView {
  id: string;
  name: string;
  purpose: string | null;
  leaderId: string;
  leaderName: string | null;
  skillsSought: string[];
  status: string;
  capacity: number | null;
  memberCount: number;
  viewerMember: boolean;
  members: TeamMemberView[];
}

export interface TeamInvitationView {
  id: string;
  teamId: string;
  teamName: string;
  createdAt: string;
}

export interface SubmissionView {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string | null;
  isOwn: boolean;
  teamId: string | null;
  title: string;
  textContent: string | null;
  projectUrl: string | null;
  evidence: string[];
  contribution: string | null;
  status: string;
  submittedAt: string | null;
  createdAt: string;
  voteCount: number | null;
  viewerVoted: boolean;
  latestReviewReason: string | null;
  attachments: AssetView[];
}

export interface NoticeView {
  id: string;
  noticeType: string;
  message: string;
  actorName: string | null;
  createdAt: string;
}

export interface AmendmentView {
  id: string;
  version: number;
  changes: Record<string, unknown>;
  reason: string;
  actorName: string | null;
  createdAt: string;
}

export interface ResultAdjustmentView {
  id: string;
  actorName: string | null;
  actorUsername: string | null;
  reason: string;
  changes: Record<string, unknown>;
  createdAt: string;
}

export interface QuestResultView {
  ranking: QuestResultRow["ranking"];
  outcome: string;
  explanation: string;
  rewardAllocation: Record<string, unknown>;
  createdAt: string;
  adjustments: ResultAdjustmentView[];
}

export interface XpView {
  id: string;
  amount: number;
  reason: string;
  sourceType: string;
  sourceId: string | null;
  createdAt: string;
}

export interface BadgeView {
  key: string;
  name: string;
  description: string;
  awardedAt: string;
}

export interface PortfolioView {
  id: string;
  title: string;
  individualContribution: string;
  createdAt: string;
}

export interface GrowthSummary {
  xpTotal: number;
  xp: XpView[];
  badges: BadgeView[];
  portfolio: PortfolioView[];
}

export interface ZoneOption {
  id: string;
  name: string;
  role: string | null;
}
