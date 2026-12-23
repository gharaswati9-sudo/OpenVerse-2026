// Shared game DTOs and display labels. Safe to import from client components.

import type { GameType } from "@/modules/games/engines";

export const GAME_DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type GameDifficulty = (typeof GAME_DIFFICULTIES)[number];

export const GAME_DIFFICULTY_LABELS: Record<GameDifficulty, string> = {
  easy: "Easy",
  normal: "Normal",
  hard: "Hard",
};

export const GAME_TYPE_LABELS: Record<GameType, string> = {
  "2048": "2048 Merge",
  tic_tac_toe: "Tic-Tac-Toe",
  sliding_puzzle: "Sliding Puzzle",
  memory_match: "Memory Match",
};

export const GAME_EVENT_STATUSES = ["draft", "published", "cancelled"] as const;
export type GameEventStatus = (typeof GAME_EVENT_STATUSES)[number];

export interface GameSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  rules: string;
  gameType: GameType;
  difficulty: GameDifficulty;
  config: Record<string, unknown>;
  active: boolean;
  sortOrder: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface GameEventSummary {
  id: string;
  gameId: string;
  gameSlug: string;
  gameName: string;
  gameType: GameType;
  gameDifficulty: GameDifficulty;
  zoneId: string | null;
  zoneName: string | null;
  zoneSlug: string | null;
  createdBy: string | null;
  creatorDisplayName: string | null;
  creatorUsername: string | null;
  title: string;
  description: string;
  eligibility: string | null;
  timezone: string;
  startsAt: string;
  endsAt: string;
  submissionOpensAt: string;
  submissionClosesAt: string;
  attemptLimit: number;
  tieBreak: "best_score_earliest";
  recognition: string;
  cancellationPolicy: string;
  status: GameEventStatus;
  cancelledAt: string | null;
  cancelledReason: string | null;
  participantCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface GameStandingView {
  rank: number;
  scoreId: string;
  userId: string;
  username: string;
  displayName: string;
  image: string | null;
  bestScore: number;
  attemptsUsed: number;
  firstSubmittedAt: string | null;
  lastSubmittedAt: string | null;
  adjustmentCount: number;
  isViewer: boolean;
}

export interface GameEventViewer {
  canManage: boolean;
  canCancel: boolean;
  canPlay: boolean;
  playBlockedReason: string | null;
  zoneRole: "owner" | "leader" | "moderator" | "member" | null;
  isMember: boolean;
  attemptsUsed: number;
  attemptsRemaining: number;
  bestScore: number | null;
  hasSubmitted: boolean;
  hasInProgressSession: boolean;
}

export interface GameDetailEventZone {
  id: string;
  name: string;
  slug: string;
}

export interface GameEventDetail extends GameEventSummary {
  game: GameSummary;
  zone: GameDetailEventZone | null;
  standings: GameStandingView[];
  viewer: GameEventViewer;
}

export interface GameSessionInfo {
  id: string;
  eventId: string;
  gameId: string;
  gameType: GameType;
  gameName: string;
  config: Record<string, unknown>;
  seed: string;
  attemptNumber: number;
  startedAt: string;
  expiresAt: string;
  endsAt: string;
  submissionOpensAt: string;
  submissionClosesAt: string;
  eventStatus: GameEventStatus;
  gameActive: boolean;
}

export interface CreatedGameSession extends GameSessionInfo {
  token: string;
}

export interface ResumeSessionView {
  id: string;
  eventId: string;
  status: "in_progress" | "submitted" | "abandoned" | "expired" | "flagged";
  score: number | null;
  attemptNumber: number;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  endsAt: string;
  submissionOpensAt: string;
  submissionClosesAt: string;
  eventStatus: GameEventStatus;
  gameActive: boolean;
  gameType: GameType;
  gameName: string;
  config: Record<string, unknown>;
  seed: string;
}

export interface SubmitScoreResult {
  sessionId: string;
  eventId: string;
  sessionStatus: "submitted";
  score: number;
  bestScore: number;
  rank: number;
  attemptsUsed: number;
  attemptsRemaining: number;
  isNewBest: boolean;
}

export interface AdjustScoreResult {
  scoreId: string;
  eventId: string;
  userId: string;
  previousScore: number;
  newScore: number;
  reason: string;
  adjustedAt: string;
}

export interface ManagedZoneOption {
  id: string;
  name: string;
  slug: string;
  role: string;
}
