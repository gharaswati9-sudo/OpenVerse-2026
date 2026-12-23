import "server-only";
import type { GameType } from "@/modules/games/engines";
import type { GameDifficulty } from "@/modules/games/types";

export interface GameRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  rules: string;
  game_type: GameType;
  difficulty: GameDifficulty;
  config: Record<string, unknown>;
  active: boolean;
  sort_order: number;
  version: number;
  created_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface GameEventRow {
  id: string;
  zone_id: string | null;
  zone_name: string | null;
  zone_slug: string | null;
  zone_visibility: string | null;
  zone_owner_id: string | null;
  zone_archived_at: Date | string | null;
  zone_deleted_at: Date | string | null;
  game_id: string;
  game_slug: string;
  game_name: string;
  game_type: GameType;
  game_config: Record<string, unknown>;
  game_difficulty: GameDifficulty;
  game_active: boolean;
  game_version: number;
  created_by: string | null;
  creator_username: string | null;
  creator_display_name: string | null;
  title: string;
  description: string;
  eligibility: string | null;
  timezone: string;
  starts_at: Date | string;
  ends_at: Date | string;
  submission_opens_at: Date | string;
  submission_closes_at: Date | string;
  attempt_limit: number;
  tie_break: "best_score_earliest";
  recognition: string;
  cancellation_policy: string;
  status: "draft" | "published" | "cancelled";
  cancelled_at: Date | string | null;
  cancelled_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  participant_count: number;
}

export interface EventCoreRow {
  id: string;
  zone_id: string | null;
  game_id: string;
  game_slug: string;
  game_name: string;
  game_type: GameType;
  game_config: Record<string, unknown>;
  game_active: boolean;
  game_version: number;
  created_by: string | null;
  title: string;
  timezone: string;
  starts_at: Date | string;
  ends_at: Date | string;
  submission_opens_at: Date | string;
  submission_closes_at: Date | string;
  attempt_limit: number;
  status: "draft" | "published" | "cancelled";
  cancelled_at: Date | string | null;
  cancelled_reason: string | null;
}

export interface SessionRow {
  id: string;
  game_event_id: string;
  user_id: string;
  game_id: string;
  attempt_number: number;
  seed: string;
  attempt_token_hash: string;
  move_log: unknown;
  status: "in_progress" | "submitted" | "abandoned" | "expired" | "flagged";
  score: number | null;
  duration_ms: number | null;
  started_at: Date | string;
  expires_at: Date | string;
  submitted_at: Date | string | null;
  idempotency_key: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface ScoreRow {
  id: string;
  game_event_id: string;
  user_id: string;
  game_id: string;
  best_score: number;
  best_session_id: string | null;
  attempts_used: number;
  first_submitted_at: Date | string | null;
  last_submitted_at: Date | string | null;
  updated_at: Date | string;
}

export interface StandingRow {
  id: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  image: string | null;
  best_score: number;
  attempts_used: number;
  first_submitted_at: Date | string | null;
  last_submitted_at: Date | string | null;
  updated_at: Date | string;
  adjustment_count: number;
}

export interface GameScoreAdjustmentRow {
  id: string;
  game_score_id: string;
  actor_id: string | null;
  previous_score: number;
  new_score: number;
  reason: string;
  created_at: Date | string;
}

export interface ZoneForEventRow {
  id: string;
  name: string;
  slug: string;
  visibility: string;
  owner_id: string;
  archived_at: Date | string | null;
  deleted_at: Date | string | null;
}

export interface UserGameProfileRow {
  id: string;
  age_confirmed_at: Date | string | null;
  onboarded_at: Date | string | null;
  deleted_at: Date | string | null;
  platform_role: "member" | "moderator" | "admin";
}
