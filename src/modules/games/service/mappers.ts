import "server-only";
import * as repository from "@/modules/games/repository";
import type { EventCoreRow, GameEventRow, GameRow, SessionRow } from "@/modules/games/repository";
import type {
  CreatedGameSession,
  GameEventSummary,
  GameSessionInfo,
  GameStandingView,
  GameSummary,
  ResumeSessionView,
} from "@/modules/games/types";
import { toIso, toNullableIso } from "./shared";

export function mapGame(row: GameRow): GameSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    rules: row.rules,
    gameType: row.game_type,
    difficulty: row.difficulty,
    config: row.config ?? {},
    active: row.active,
    sortOrder: row.sort_order,
    version: row.version,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function mapEventSummary(row: GameEventRow): GameEventSummary {
  return {
    id: row.id,
    gameId: row.game_id,
    gameSlug: row.game_slug,
    gameName: row.game_name,
    gameType: row.game_type,
    gameDifficulty: row.game_difficulty,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    createdBy: row.created_by,
    creatorDisplayName: row.creator_display_name,
    creatorUsername: row.creator_username,
    title: row.title,
    description: row.description,
    eligibility: row.eligibility,
    timezone: row.timezone,
    startsAt: toIso(row.starts_at),
    endsAt: toIso(row.ends_at),
    submissionOpensAt: toIso(row.submission_opens_at),
    submissionClosesAt: toIso(row.submission_closes_at),
    attemptLimit: row.attempt_limit,
    tieBreak: row.tie_break,
    recognition: row.recognition,
    cancellationPolicy: row.cancellation_policy,
    status: row.status,
    cancelledAt: toNullableIso(row.cancelled_at),
    cancelledReason: row.cancelled_reason,
    participantCount: row.participant_count,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function mapStanding(
  row: repository.StandingRow,
  rank: number,
  viewerId: string,
): GameStandingView {
  const username = row.username ?? "member";
  return {
    rank,
    scoreId: row.id,
    userId: row.user_id,
    username,
    displayName: row.display_name ?? username,
    image: row.image,
    bestScore: row.best_score,
    attemptsUsed: row.attempts_used,
    firstSubmittedAt: toNullableIso(row.first_submitted_at),
    lastSubmittedAt: toNullableIso(row.last_submitted_at),
    adjustmentCount: row.adjustment_count,
    isViewer: row.user_id === viewerId,
  };
}

function mapSessionInfo(session: SessionRow, event: EventCoreRow): GameSessionInfo {
  return {
    id: session.id,
    eventId: session.game_event_id,
    gameId: session.game_id,
    gameType: event.game_type,
    gameName: event.game_name,
    config: event.game_config ?? {},
    seed: session.seed,
    attemptNumber: session.attempt_number,
    startedAt: toIso(session.started_at),
    expiresAt: toIso(session.expires_at),
    endsAt: toIso(event.ends_at),
    submissionOpensAt: toIso(event.submission_opens_at),
    submissionClosesAt: toIso(event.submission_closes_at),
    eventStatus: event.status,
    gameActive: event.game_active,
  };
}

export function mapCreatedSession(
  session: SessionRow,
  event: EventCoreRow,
  token: string,
): CreatedGameSession {
  return {
    ...mapSessionInfo(session, event),
    token,
  };
}

export function mapResumeSession(session: SessionRow, event: EventCoreRow): ResumeSessionView {
  return {
    id: session.id,
    eventId: session.game_event_id,
    status: session.status,
    score: session.score,
    attemptNumber: session.attempt_number,
    startedAt: toIso(session.started_at),
    expiresAt: toIso(session.expires_at),
    submittedAt: toNullableIso(session.submitted_at),
    endsAt: toIso(event.ends_at),
    submissionOpensAt: toIso(event.submission_opens_at),
    submissionClosesAt: toIso(event.submission_closes_at),
    eventStatus: event.status,
    gameActive: event.game_active,
    gameType: event.game_type,
    gameName: event.game_name,
    config: event.game_config ?? {},
    seed: session.seed,
  };
}
