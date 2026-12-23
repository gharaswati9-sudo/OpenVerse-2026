import "server-only";
export { isUuid } from "./repository/shared";
export type {
  GameRow,
  GameEventRow,
  EventCoreRow,
  SessionRow,
  ScoreRow,
  StandingRow,
  GameScoreAdjustmentRow,
  ZoneForEventRow,
  UserGameProfileRow,
} from "./repository/types";
export {
  getPlatformRole,
  findUserGameProfile,
  findZoneForEvent,
  getZoneMembership,
  getZoneMembershipWithClient,
  listManageableZones,
} from "./repository/access";
export {
  listGames,
  findGameBySlug,
  findGameById,
  insertGame,
  updateGame,
} from "./repository/catalog";
export type { GamePatch } from "./repository/catalog";
export {
  insertGameEvent,
  listAccessibleEvents,
  findEventRowById,
  findEventCoreById,
  findEventCoreForUpdate,
  findEventCoreForShare,
  cancelEventRow,
  listEventStandings,
} from "./repository/events";
export type { InsertGameEventInput, ListEventsParams } from "./repository/events";
export {
  insertZoneMemberEventNotifications,
  insertParticipantEventNotifications,
  insertGameEventReminderNotifications,
  insertGameEventResultNotifications,
} from "./repository/notifications";
export {
  lockUserEventAttempts,
  getUserSessionSummary,
  expireSessionIfStale,
  expireStaleSessions,
  countSessionsForUser,
  insertSession,
  findSessionById,
  lockSessionForUpdate,
  findSessionByIdempotencyKey,
  markSessionStatus,
  markSessionSubmitted,
} from "./repository/sessions";
export type { UserSessionSummary } from "./repository/sessions";
export {
  findScoreByEventUser,
  findScoreByEventUserWithClient,
  upsertScore,
  rankForScore,
  lockScoreForEvent,
  updateScoreValue,
  insertScoreAdjustment,
} from "./repository/scores";
