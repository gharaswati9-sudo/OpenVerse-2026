import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import {
  DELETION_OPEN_STATUSES,
  EXPORT_ROW_LIMIT,
  type DataRequestStatus,
  type DataRequestType,
  type PublicDataRequest,
} from "@/modules/rights/policy";

type ExportRow = Record<string, unknown>;

const DATA_REQUEST_COLUMNS = `id, request_type, status, confirmed_at, scheduled_for,
  processing_started_at, completed_at, error, created_at, updated_at`;

interface DataRequestDbRow {
  id: string;
  request_type: DataRequestType;
  status: DataRequestStatus;
  confirmed_at: Date | string | null;
  scheduled_for: Date | string | null;
  processing_started_at: Date | string | null;
  completed_at: Date | string | null;
  error: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface LockedDataRequestDbRow extends DataRequestDbRow {
  user_id: string;
  confirmation_token_hash: string | null;
}

export interface LockedDeletionRequest extends PublicDataRequest {
  userId: string;
  confirmationTokenHash: string | null;
}

export interface AccountForRights {
  id: string;
  email: string | null;
  username: string | null;
  displayName: string | null;
  deletedAt: string | null;
  anonymizedAt: string | null;
}

export interface ExportDataCollection {
  profile: ExportRow | null;
  interests: string[];
  skills: ExportRow[];
  privacySettings: ExportRow[];
  ownedZones: ExportRow[];
  zoneMemberships: ExportRow[];
  problems: ExportRow[];
  problemComments: ExportRow[];
  questsCreated: ExportRow[];
  questParticipations: ExportRow[];
  submissions: ExportRow[];
  votes: ExportRow[];
  zonePosts: ExportRow[];
  comments: ExportRow[];
  notifications: ExportRow[];
  xpTransactions: ExportRow[];
  badgeAwards: ExportRow[];
  portfolioItems: ExportRow[];
  gameSessions: ExportRow[];
  gameScores: ExportRow[];
  gameEventsCreated: ExportRow[];
  dataRequests: ExportRow[];
  truncatedSections: string[];
}

export interface AnonymizationSummary {
  removed: {
    sessions: number;
    accounts: number;
    interests: number;
    skills: number;
    privacySettings: number;
    locationPreferences: number;
    savedPlaces: number;
    notifications: number;
    notificationPreferences: number;
    gameScores: number;
    gameSessions: number;
    portfolioItems: number;
    zoneMemberships: number;
    zoneJoinRequests: number;
    blocks: number;
    mutes: number;
    uploadedAssetsMarkedDeleted: number;
    emailDeliveriesRedacted: number;
  };
  anonymized: {
    profileFieldsCleared: boolean;
    contentRetained: string[];
  };
}

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapDataRequest(row: DataRequestDbRow): PublicDataRequest {
  return {
    id: row.id,
    requestType: row.request_type,
    status: row.status,
    confirmedAt: toIso(row.confirmed_at),
    scheduledFor: toIso(row.scheduled_for),
    processingStartedAt: toIso(row.processing_started_at),
    completedAt: toIso(row.completed_at),
    error: row.error,
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date(0).toISOString(),
  };
}

function mapLockedDeletion(row: LockedDataRequestDbRow): LockedDeletionRequest {
  return {
    ...mapDataRequest(row),
    userId: row.user_id,
    confirmationTokenHash: row.confirmation_token_hash,
  };
}

export async function findAccountForRights(
  client: PoolClient,
  userId: string,
  forUpdate = false,
): Promise<AccountForRights | null> {
  const result = await client.query<{
    id: string;
    email: string | null;
    username: string | null;
    display_name: string | null;
    deleted_at: Date | string | null;
    anonymized_at: Date | string | null;
  }>(
    `SELECT id, email, username, display_name, deleted_at, anonymized_at
     FROM users WHERE id = $1${forUpdate ? " FOR UPDATE" : ""}`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    displayName: row.display_name,
    deletedAt: toIso(row.deleted_at),
    anonymizedAt: toIso(row.anonymized_at),
  };
}

export async function findLatestOpenDeletionForUpdate(
  client: PoolClient,
  userId: string,
): Promise<LockedDeletionRequest | null> {
  const result = await client.query<LockedDataRequestDbRow>(
    `SELECT ${DATA_REQUEST_COLUMNS}, user_id, confirmation_token_hash
     FROM data_requests
     WHERE user_id = $1 AND request_type = 'deletion' AND status = ANY($2::text[])
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [userId, [...DELETION_OPEN_STATUSES]],
  );
  const row = result.rows[0];
  return row ? mapLockedDeletion(row) : null;
}

export async function insertDeletionRequest(
  client: PoolClient,
  userId: string,
  tokenHash: string,
): Promise<PublicDataRequest> {
  const result = await client.query<DataRequestDbRow>(
    `INSERT INTO data_requests (user_id, request_type, status, confirmation_token_hash)
     VALUES ($1, 'deletion', 'pending_confirmation', $2)
     RETURNING ${DATA_REQUEST_COLUMNS}`,
    [userId, tokenHash],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Deletion request insert returned no row");
  return mapDataRequest(row);
}

export async function lockDeletionRequestForUser(
  client: PoolClient,
  requestId: string,
  userId: string,
): Promise<LockedDeletionRequest | null> {
  const result = await client.query<LockedDataRequestDbRow>(
    `SELECT ${DATA_REQUEST_COLUMNS}, user_id, confirmation_token_hash
     FROM data_requests
     WHERE id = $1 AND user_id = $2 AND request_type = 'deletion'
     FOR UPDATE`,
    [requestId, userId],
  );
  const row = result.rows[0];
  return row ? mapLockedDeletion(row) : null;
}

export async function lockDeletionRequestById(
  client: PoolClient,
  requestId: string,
): Promise<LockedDeletionRequest | null> {
  const result = await client.query<LockedDataRequestDbRow>(
    `SELECT ${DATA_REQUEST_COLUMNS}, user_id, confirmation_token_hash
     FROM data_requests
     WHERE id = $1 AND request_type = 'deletion'
     FOR UPDATE`,
    [requestId],
  );
  const row = result.rows[0];
  return row ? mapLockedDeletion(row) : null;
}

export async function confirmDeletionSchedule(
  client: PoolClient,
  requestId: string,
  userId: string,
  coolingPeriodDays: number,
): Promise<PublicDataRequest | null> {
  const result = await client.query<DataRequestDbRow>(
    `UPDATE data_requests
     SET status = 'scheduled',
         confirmed_at = now(),
         scheduled_for = now() + ($3::int * interval '1 day'),
         error = NULL
     WHERE id = $1 AND user_id = $2 AND request_type = 'deletion'
       AND status = 'pending_confirmation'
     RETURNING ${DATA_REQUEST_COLUMNS}`,
    [requestId, userId, coolingPeriodDays],
  );
  const row = result.rows[0];
  return row ? mapDataRequest(row) : null;
}

export async function cancelDeletionRequest(
  client: PoolClient,
  requestId: string,
  userId: string,
): Promise<PublicDataRequest | null> {
  const result = await client.query<DataRequestDbRow>(
    `UPDATE data_requests
     SET status = 'cancelled',
         confirmation_token_hash = NULL,
         error = NULL
     WHERE id = $1 AND user_id = $2 AND request_type = 'deletion'
       AND status IN ('pending_confirmation', 'scheduled')
     RETURNING ${DATA_REQUEST_COLUMNS}`,
    [requestId, userId],
  );
  const row = result.rows[0];
  return row ? mapDataRequest(row) : null;
}

export async function insertExportRequest(
  client: PoolClient,
  userId: string,
): Promise<PublicDataRequest> {
  const result = await client.query<DataRequestDbRow>(
    `INSERT INTO data_requests (user_id, request_type, status, processing_started_at)
     VALUES ($1, 'export', 'processing', now())
     RETURNING ${DATA_REQUEST_COLUMNS}`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Export request insert returned no row");
  return mapDataRequest(row);
}

export async function completeExportRequest(
  client: PoolClient,
  requestId: string,
  userId: string,
  document: Record<string, unknown>,
): Promise<PublicDataRequest | null> {
  const result = await client.query<DataRequestDbRow>(
    `UPDATE data_requests
     SET status = 'completed',
         processing_started_at = COALESCE(processing_started_at, now()),
         completed_at = now(),
         result = $3::jsonb,
         error = NULL
     WHERE id = $1 AND user_id = $2 AND request_type = 'export'
     RETURNING ${DATA_REQUEST_COLUMNS}`,
    [requestId, userId, JSON.stringify(document)],
  );
  const row = result.rows[0];
  return row ? mapDataRequest(row) : null;
}

export async function findLatestCompletedExport(
  userId: string,
): Promise<{ request: PublicDataRequest; document: Record<string, unknown> } | null> {
  const result = await query<DataRequestDbRow & { result: unknown }>(
    `SELECT ${DATA_REQUEST_COLUMNS}, result
     FROM data_requests
     WHERE user_id = $1 AND request_type = 'export' AND status = 'completed'
       AND result IS NOT NULL
     ORDER BY completed_at DESC NULLS LAST, created_at DESC
     LIMIT 1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  if (!row.result || typeof row.result !== "object" || Array.isArray(row.result)) return null;
  return {
    request: mapDataRequest(row),
    document: row.result as Record<string, unknown>,
  };
}

export async function listDataRequests(userId: string, limit = 50): Promise<PublicDataRequest[]> {
  const result = await query<DataRequestDbRow>(
    `SELECT ${DATA_REQUEST_COLUMNS}
     FROM data_requests
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return result.rows.map(mapDataRequest);
}

async function boundedRows(
  client: PoolClient,
  section: string,
  sql: string,
  params: unknown[],
  truncatedSections: string[],
): Promise<ExportRow[]> {
  const result = await client.query<ExportRow>(`${sql} LIMIT $${params.length + 1}`, [
    ...params,
    EXPORT_ROW_LIMIT + 1,
  ]);
  if (result.rows.length > EXPORT_ROW_LIMIT) {
    truncatedSections.push(section);
    return result.rows.slice(0, EXPORT_ROW_LIMIT);
  }
  return result.rows;
}

export async function collectExportData(
  client: PoolClient,
  userId: string,
  excludeRequestId: string,
): Promise<ExportDataCollection> {
  const truncatedSections: string[] = [];
  const bounded = (section: string, sql: string, params: unknown[] = [userId]) =>
    boundedRows(client, section, sql, params, truncatedSections);

  const profileResult = await client.query<ExportRow>(
    `SELECT id, username, display_name, name, email, image, bio, city_label, links,
            age_confirmed_at, onboarded_at, platform_role, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [userId],
  );

  const interests = await bounded(
    "interests",
    `SELECT interest
     FROM user_interests
     WHERE user_id = $1
     ORDER BY interest`,
  );

  const skills = await bounded(
    "skills",
    `SELECT s.name, us.level
     FROM user_skills us
     JOIN skills s ON s.id = us.skill_id
     WHERE us.user_id = $1
     ORDER BY s.name`,
  );

  const privacySettings = await bounded(
    "privacySettings",
    `SELECT field, visibility, updated_at
     FROM user_privacy_settings
     WHERE user_id = $1
     ORDER BY field`,
  );

  const ownedZones = await bounded(
    "ownedZones",
    `SELECT id, name, slug, category, visibility, scope,
            CASE
              WHEN deleted_at IS NOT NULL THEN 'deleted'
              WHEN archived_at IS NOT NULL THEN 'archived'
              ELSE 'active'
            END AS status,
            created_at, updated_at, archived_at, deleted_at
     FROM zones
     WHERE owner_id = $1
     ORDER BY created_at DESC`,
  );

  const zoneMemberships = await bounded(
    "zoneMemberships",
    `SELECT zm.zone_id, z.name AS zone_name, z.slug AS zone_slug, zm.role, zm.joined_at
     FROM zone_members zm
     JOIN zones z ON z.id = zm.zone_id
     WHERE zm.user_id = $1
     ORDER BY zm.joined_at DESC`,
  );

  const problems = await bounded(
    "problems",
    `SELECT id, zone_id, title, context, category, desired_outcome, safety_considerations,
            area_label, status, created_at, updated_at
     FROM problems
     WHERE created_by = $1
     ORDER BY created_at DESC`,
  );

  const problemComments = await bounded(
    "problemComments",
    `SELECT pc.id, pc.problem_id, p.title AS problem_title, pc.body, pc.created_at
     FROM problem_comments pc
     JOIN problems p ON p.id = pc.problem_id
     WHERE pc.author_id = $1
     ORDER BY pc.created_at DESC`,
  );

  const questsCreated = await bounded(
    "questsCreated",
    `SELECT id, zone_id, title, goal, brief, category, difficulty, rules, eligibility, format,
            mode, quest_type, capacity, required_skills, deliverables, evidence_criteria,
            safety_guidance, rewards, submission_deadline, voting_deadline, review_deadline,
            start_at, end_at, status, tie_break, vote_mode, created_at, updated_at
     FROM quest_instances
     WHERE created_by = $1
     ORDER BY created_at DESC`,
  );

  const questParticipations = await bounded(
    "questParticipations",
    `SELECT qp.quest_instance_id, qi.title AS quest_title, qi.zone_id, qp.status,
            qp.joined_at, qp.left_at
     FROM quest_participants qp
     JOIN quest_instances qi ON qi.id = qp.quest_instance_id
     WHERE qp.user_id = $1
     ORDER BY qp.joined_at DESC`,
  );

  const submissions = await bounded(
    "submissions",
    `SELECT id, quest_instance_id, team_id, title, text_content, project_url, evidence,
            contribution, status, version, submitted_at, created_at, updated_at
     FROM quest_submissions
     WHERE author_id = $1
     ORDER BY created_at DESC`,
  );

  const votes = await bounded(
    "votes",
    `SELECT quest_instance_id, submission_id, created_at
     FROM votes
     WHERE voter_id = $1
     ORDER BY created_at DESC`,
  );

  const zonePosts = await bounded(
    "zonePosts",
    `SELECT id, zone_id, title, body, kind, status, pinned, created_at, updated_at
     FROM zone_posts
     WHERE author_id = $1
     ORDER BY created_at DESC`,
  );

  const comments = await bounded(
    "comments",
    `SELECT id, post_id, body, status, created_at, updated_at
     FROM comments
     WHERE author_id = $1
     ORDER BY created_at DESC`,
  );

  const notifications = await bounded(
    "notifications",
    `SELECT id, type, title, body, link_path, read_at, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC`,
  );

  const xpTransactions = await bounded(
    "xpTransactions",
    `SELECT id, source_type, source_id, reason, amount, created_at
     FROM xp_transactions
     WHERE user_id = $1
     ORDER BY created_at DESC`,
  );

  const badgeAwards = await bounded(
    "badgeAwards",
    `SELECT ba.id, b.key AS badge_key, b.name AS badge_name, b.version AS badge_version,
            ba.source_type, ba.source_id, ba.evidence, ba.awarded_at
     FROM badge_awards ba
     JOIN badges b ON b.id = ba.badge_id
     WHERE ba.user_id = $1
     ORDER BY ba.awarded_at DESC`,
  );

  const portfolioItems = await bounded(
    "portfolioItems",
    `SELECT id, quest_instance_id, submission_id, title, individual_contribution, evidence,
            created_at
     FROM portfolio_items
     WHERE user_id = $1
     ORDER BY created_at DESC`,
  );

  const gameSessions = await bounded(
    "gameSessions",
    `SELECT gs.id, gs.game_event_id, ge.title AS event_title, gs.game_id,
            g.slug AS game_slug, g.name AS game_name, gs.attempt_number, gs.status,
            gs.score, gs.duration_ms, gs.started_at, gs.expires_at, gs.submitted_at,
            gs.created_at
     FROM game_sessions gs
     JOIN game_events ge ON ge.id = gs.game_event_id
     JOIN games g ON g.id = gs.game_id
     WHERE gs.user_id = $1
     ORDER BY gs.started_at DESC`,
  );

  const gameScores = await bounded(
    "gameScores",
    `SELECT gs.id, gs.game_event_id, ge.title AS event_title, gs.game_id,
            g.slug AS game_slug, g.name AS game_name, gs.best_score, gs.attempts_used,
            gs.first_submitted_at, gs.last_submitted_at, gs.updated_at
     FROM game_scores gs
     JOIN game_events ge ON ge.id = gs.game_event_id
     JOIN games g ON g.id = gs.game_id
     WHERE gs.user_id = $1
     ORDER BY gs.updated_at DESC`,
  );

  const gameEventsCreated = await bounded(
    "gameEventsCreated",
    `SELECT ge.id, ge.zone_id, ge.game_id, g.name AS game_name, ge.title, ge.description,
            ge.eligibility, ge.timezone, ge.starts_at, ge.ends_at, ge.submission_opens_at,
            ge.submission_closes_at, ge.attempt_limit, ge.tie_break, ge.recognition,
            ge.cancellation_policy, ge.status, ge.created_at, ge.updated_at
     FROM game_events ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.created_by = $1
     ORDER BY ge.created_at DESC`,
  );

  const dataRequests = await bounded(
    "dataRequests",
    `SELECT id, request_type, status, confirmed_at, scheduled_for, processing_started_at,
            completed_at, error, created_at, updated_at
     FROM data_requests
     WHERE user_id = $1 AND id <> $2::uuid
     ORDER BY created_at DESC`,
    [userId, excludeRequestId],
  );

  return {
    profile: profileResult.rows[0] ?? null,
    interests: interests.map((row) => String(row.interest ?? "")),
    skills,
    privacySettings,
    ownedZones,
    zoneMemberships,
    problems,
    problemComments,
    questsCreated,
    questParticipations,
    submissions,
    votes,
    zonePosts,
    comments,
    notifications,
    xpTransactions,
    badgeAwards,
    portfolioItems,
    gameSessions,
    gameScores,
    gameEventsCreated,
    dataRequests,
    truncatedSections,
  };
}

export async function listDueDeletionRequests(
  now: Date,
  limit = 20,
): Promise<Array<{ id: string; userId: string }>> {
  const result = await query<{ id: string; user_id: string }>(
    `SELECT id, user_id
     FROM data_requests
     WHERE request_type = 'deletion'
       AND status = 'scheduled'
       AND scheduled_for IS NOT NULL
       AND scheduled_for <= $1
     ORDER BY scheduled_for ASC
     LIMIT $2`,
    [now, limit],
  );
  return result.rows.map((row) => ({ id: row.id, userId: row.user_id }));
}

export async function markDeletionProcessing(
  client: PoolClient,
  requestId: string,
  now: Date,
): Promise<void> {
  await client.query(
    `UPDATE data_requests
     SET status = 'processing',
         processing_started_at = COALESCE(processing_started_at, $2),
         error = NULL
     WHERE id = $1 AND request_type = 'deletion'
       AND status IN ('scheduled', 'processing')`,
    [requestId, now],
  );
}

export async function anonymizeUserAccount(
  client: PoolClient,
  userId: string,
  now: Date,
): Promise<AnonymizationSummary> {
  const sessions = await client.query(`DELETE FROM sessions WHERE "userId" = $1`, [userId]);
  const accounts = await client.query(`DELETE FROM accounts WHERE "userId" = $1`, [userId]);
  const interests = await client.query("DELETE FROM user_interests WHERE user_id = $1", [userId]);
  const skills = await client.query("DELETE FROM user_skills WHERE user_id = $1", [userId]);
  const privacySettings = await client.query(
    "DELETE FROM user_privacy_settings WHERE user_id = $1",
    [userId],
  );
  const locationPreferences = await client.query(
    "DELETE FROM user_location_preferences WHERE user_id = $1",
    [userId],
  );
  const savedPlaces = await client.query("DELETE FROM saved_places WHERE user_id = $1", [userId]);
  const notifications = await client.query("DELETE FROM notifications WHERE user_id = $1", [
    userId,
  ]);
  const notificationPreferences = await client.query(
    "DELETE FROM notification_preferences WHERE user_id = $1",
    [userId],
  );
  const emailDeliveries = await client.query(
    `UPDATE email_deliveries
     SET user_id = NULL, to_email = 'redacted@deleted.invalid'
     WHERE user_id = $1`,
    [userId],
  );
  const blocks = await client.query("DELETE FROM blocks WHERE blocker_id = $1 OR blocked_id = $1", [
    userId,
  ]);
  const mutes = await client.query("DELETE FROM mutes WHERE user_id = $1", [userId]);
  const gameScores = await client.query("DELETE FROM game_scores WHERE user_id = $1", [userId]);
  const gameSessions = await client.query("DELETE FROM game_sessions WHERE user_id = $1", [userId]);
  const portfolioItems = await client.query("DELETE FROM portfolio_items WHERE user_id = $1", [
    userId,
  ]);
  const zoneMemberships = await client.query(
    `DELETE FROM zone_members zm
     WHERE zm.user_id = $1
       AND NOT EXISTS (
         SELECT 1 FROM zones z WHERE z.id = zm.zone_id AND z.owner_id = $1
       )`,
    [userId],
  );
  const zoneJoinRequests = await client.query("DELETE FROM zone_join_requests WHERE user_id = $1", [
    userId,
  ]);
  const uploadedAssets = await client.query(
    `UPDATE uploaded_assets
     SET status = 'deleted'
     WHERE owner_user_id = $1 AND status <> 'deleted'`,
    [userId],
  );
  const users = await client.query(
    `UPDATE users
     SET deleted_at = COALESCE(deleted_at, $2),
         anonymized_at = COALESCE(anonymized_at, $2),
         name = NULL,
         email = NULL,
         "emailVerified" = NULL,
         image = NULL,
         username = NULL,
         display_name = NULL,
         bio = NULL,
         city_label = NULL,
         links = '[]'::jsonb,
         platform_role = 'member',
         suspended_until = NULL,
         discovery_restricted_until = NULL
     WHERE id = $1`,
    [userId, now],
  );

  return {
    removed: {
      sessions: sessions.rowCount ?? 0,
      accounts: accounts.rowCount ?? 0,
      interests: interests.rowCount ?? 0,
      skills: skills.rowCount ?? 0,
      privacySettings: privacySettings.rowCount ?? 0,
      locationPreferences: locationPreferences.rowCount ?? 0,
      savedPlaces: savedPlaces.rowCount ?? 0,
      notifications: notifications.rowCount ?? 0,
      notificationPreferences: notificationPreferences.rowCount ?? 0,
      gameScores: gameScores.rowCount ?? 0,
      gameSessions: gameSessions.rowCount ?? 0,
      portfolioItems: portfolioItems.rowCount ?? 0,
      zoneMemberships: zoneMemberships.rowCount ?? 0,
      zoneJoinRequests: zoneJoinRequests.rowCount ?? 0,
      blocks: blocks.rowCount ?? 0,
      mutes: mutes.rowCount ?? 0,
      uploadedAssetsMarkedDeleted: uploadedAssets.rowCount ?? 0,
      emailDeliveriesRedacted: emailDeliveries.rowCount ?? 0,
    },
    anonymized: {
      profileFieldsCleared: (users.rowCount ?? 0) > 0,
      contentRetained: [
        "zones",
        "zone_posts",
        "comments",
        "problems",
        "problem_comments",
        "quest_instances",
        "quest_submissions",
        "votes",
        "quest_participants",
        "xp_transactions",
        "badge_awards",
        "game_events",
        "reports",
        "moderation_cases",
        "moderation_actions",
        "appeals",
        "audit_logs",
      ],
    },
  };
}

export async function completeDeletionRequest(
  client: PoolClient,
  requestId: string,
  userId: string,
  result: Record<string, unknown>,
): Promise<PublicDataRequest | null> {
  const updated = await client.query<DataRequestDbRow>(
    `UPDATE data_requests
     SET status = 'completed',
         processing_started_at = COALESCE(processing_started_at, now()),
         completed_at = now(),
         confirmation_token_hash = NULL,
         result = $3::jsonb,
         error = NULL
     WHERE id = $1 AND user_id = $2 AND request_type = 'deletion'
     RETURNING ${DATA_REQUEST_COLUMNS}`,
    [requestId, userId, JSON.stringify(result)],
  );
  const row = updated.rows[0];
  return row ? mapDataRequest(row) : null;
}

export async function failDeletionRequest(
  client: PoolClient,
  requestId: string,
  userId: string,
  errorMessage: string,
): Promise<PublicDataRequest | null> {
  const result = await client.query<DataRequestDbRow>(
    `UPDATE data_requests
     SET status = 'failed',
         error = $3
     WHERE id = $1 AND user_id = $2 AND request_type = 'deletion'
       AND status IN ('scheduled', 'processing')
     RETURNING ${DATA_REQUEST_COLUMNS}`,
    [requestId, userId, errorMessage.slice(0, 1000)],
  );
  const row = result.rows[0];
  return row ? mapDataRequest(row) : null;
}

export async function resetLocationPreferences(
  client: PoolClient,
  userId: string,
): Promise<{ savedPlacesRemoved: number }> {
  await client.query(
    `INSERT INTO user_location_preferences
       (user_id, discovery_enabled, people_radar_opt_in, source, city_label, area_label,
        country_code, lat_coarse, lng_coarse, geohash)
     VALUES ($1, false, false, NULL, NULL, NULL, NULL, NULL, NULL, NULL)
     ON CONFLICT (user_id) DO UPDATE SET
       discovery_enabled = false,
       people_radar_opt_in = false,
       source = NULL,
       city_label = NULL,
       area_label = NULL,
       country_code = NULL,
       lat_coarse = NULL,
       lng_coarse = NULL,
       geohash = NULL,
       updated_at = now()`,
    [userId],
  );
  const savedPlaces = await client.query("DELETE FROM saved_places WHERE user_id = $1", [userId]);
  return { savedPlacesRemoved: savedPlaces.rowCount ?? 0 };
}
