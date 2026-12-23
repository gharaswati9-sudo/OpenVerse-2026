import "server-only";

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
