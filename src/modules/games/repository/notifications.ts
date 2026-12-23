import "server-only";
import type { PoolClient } from "pg";

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function insertZoneMemberEventNotifications(
  client: PoolClient,
  input: {
    zoneId: string;
    excludeUserId: string | null;
    title: string;
    body: string;
    linkPath: string;
    data: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO notifications (user_id, type, title, body, link_path, data)
     SELECT zm.user_id, 'game_event', $2, $3, $4, $5::jsonb
     FROM zone_members zm
     WHERE zm.zone_id = $1
       AND ($6::uuid IS NULL OR zm.user_id <> $6::uuid)`,
    [
      input.zoneId,
      input.title,
      input.body,
      input.linkPath,
      JSON.stringify(input.data ?? {}),
      input.excludeUserId,
    ],
  );
}

export async function insertParticipantEventNotifications(
  client: PoolClient,
  input: {
    eventId: string;
    excludeUserId: string | null;
    title: string;
    body: string;
    linkPath: string;
    data: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO notifications (user_id, type, title, body, link_path, data)
     SELECT DISTINCT p.user_id, 'game_event', $2, $3, $4, $5::jsonb
     FROM (
       SELECT user_id FROM game_sessions WHERE game_event_id = $1
       UNION
       SELECT user_id FROM game_scores WHERE game_event_id = $1
     ) p
     WHERE ($6::uuid IS NULL OR p.user_id <> $6::uuid)`,
    [
      input.eventId,
      input.title,
      input.body,
      input.linkPath,
      JSON.stringify(input.data ?? {}),
      input.excludeUserId,
    ],
  );
}

export async function insertGameEventReminderNotifications(
  client: PoolClient,
  now: Date,
): Promise<number> {
  const result = await client.query(
    `WITH targets AS (
       SELECT zm.user_id, e.id, e.game_id, e.zone_id, e.title, e.created_by
       FROM game_events e
       JOIN zone_members zm ON zm.zone_id = e.zone_id
       WHERE e.status = 'published'
         AND e.starts_at > $1::timestamptz
         AND e.starts_at <= $1::timestamptz + interval '24 hours'
       UNION
       SELECT p.user_id, e.id, e.game_id, e.zone_id, e.title, e.created_by
       FROM game_events e
       JOIN (
         SELECT game_event_id, user_id FROM game_sessions
         UNION
         SELECT game_event_id, user_id FROM game_scores
       ) p ON p.game_event_id = e.id
       WHERE e.status = 'published'
         AND e.starts_at > $1::timestamptz
         AND e.starts_at <= $1::timestamptz + interval '24 hours'
     )
     INSERT INTO notifications (user_id, type, title, body, link_path, data)
     SELECT DISTINCT ON (t.user_id, t.id)
       t.user_id,
       'game_event',
       left('Reminder: ' || t.title, 160),
       left('A quest game event you can join starts within 24 hours. Review the rules and be ready to play.', 2000),
       '/games/events/' || t.id::text,
       jsonb_build_object('eventId', t.id, 'gameId', t.game_id, 'zoneId', t.zone_id, 'kind', 'reminder')
     FROM targets t
     WHERE (t.created_by IS NULL OR t.user_id <> t.created_by)
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.user_id = t.user_id
           AND n.type = 'game_event'
           AND n.data->>'kind' = 'reminder'
           AND n.data->>'eventId' = t.id::text
       )
     RETURNING id`,
    [now],
  );
  return result.rowCount ?? 0;
}

export async function insertGameEventResultNotifications(
  client: PoolClient,
  now: Date,
): Promise<number> {
  const result = await client.query(
    `WITH participants AS (
       SELECT game_event_id, user_id FROM game_scores
       UNION
       SELECT game_event_id, user_id FROM game_sessions
     )
     INSERT INTO notifications (user_id, type, title, body, link_path, data)
     SELECT DISTINCT
       p.user_id,
       'game_event',
       left('Results are in: ' || e.title, 160),
       left('The quest game event has ended. Open it to review the final standings and verified scores.', 2000),
       '/games/events/' || e.id::text,
       jsonb_build_object('eventId', e.id, 'gameId', e.game_id, 'zoneId', e.zone_id, 'kind', 'result')
     FROM game_events e
     JOIN participants p ON p.game_event_id = e.id
     WHERE e.status = 'published'
       AND e.ends_at <= $1::timestamptz
       AND e.ends_at > $1::timestamptz - interval '7 days'
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.user_id = p.user_id
           AND n.type = 'game_event'
           AND n.data->>'kind' = 'result'
           AND n.data->>'eventId' = e.id::text
       )
     RETURNING id`,
    [now],
  );
  return result.rowCount ?? 0;
}
