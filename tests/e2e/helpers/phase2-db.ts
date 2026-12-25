import { randomBytes } from "node:crypto";
import { Client } from "pg";
import type { Browser, BrowserContext, Page } from "@playwright/test";

/**
 * E2E data helpers for Phase 2. Real Google OAuth is not available in test
 * runs, so users and Auth.js database sessions are seeded directly in a
 * disposable test database (TEST_DATABASE_URL). When TEST_DATABASE_URL is
 * missing or unreachable, `available` stays false and specs skip themselves.
 */

export interface SeededUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  sessionToken: string;
}

export interface SeededZone {
  id: string;
  slug: string;
  name: string;
}

export interface SeededActivity {
  id: string;
  title: string;
  exactVenueName: string;
}

async function deleteAuditLogsForTest(client: Client, userIds: string[]): Promise<void> {
  await client.query("ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_append_only");
  try {
    await client.query("DELETE FROM audit_logs WHERE actor_user_id = ANY($1::uuid[])", [userIds]);
  } finally {
    await client.query("ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_append_only");
  }
}

interface ZoneSeedOptions {
  name: string;
  slug: string;
  visibility?: "public" | "unlisted" | "private";
  joinPolicy?: "open" | "request" | "invite_only";
  areaLabel?: string | null;
  countryCode?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export class Phase2Db {
  available = false;
  private client: Client | null = null;
  readonly runId = randomBytes(4).toString("hex");
  private sequence = 0;
  private userIds: string[] = [];
  private zoneIds: string[] = [];
  private activityIds: string[] = [];

  async connect(): Promise<void> {
    const connectionString = process.env.TEST_DATABASE_URL;
    if (!connectionString) return;
    const client = new Client({ connectionString, connectionTimeoutMillis: 6000 });
    try {
      await client.connect();
    } catch {
      return;
    }
    this.client = client;
    this.available = true;
  }

  private requireClient(): Client {
    if (!this.client) throw new Error("Test database is not connected");
    return this.client;
  }

  async createUser(label: string, displayName?: string): Promise<SeededUser> {
    const client = this.requireClient();
    this.sequence += 1;
    const username = `e2e${label}${this.sequence}_${this.runId}`.slice(0, 30);
    const email = `p2e2e-${this.runId}-${label}${this.sequence}@example.test`;
    const name = displayName ?? `E2E ${label} ${this.runId}`;
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO users (name, email, username, display_name, age_confirmed_at, onboarded_at, "emailVerified")
       VALUES ($1, $2, $3, $4, now(), now(), now())
       RETURNING id`,
      [name, email, username, name],
    );
    const id = inserted.rows[0].id;
    this.userIds.push(id);
    const sessionToken = randomBytes(32).toString("base64url");
    await client.query(
      `INSERT INTO sessions ("sessionToken", "userId", expires)
       VALUES ($1, $2, now() + interval '2 hours')`,
      [sessionToken, id],
    );
    return { id, username, displayName: name, email, sessionToken };
  }

  async createZone(ownerId: string, options: ZoneSeedOptions): Promise<SeededZone> {
    const client = this.requireClient();
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO zones
         (name, slug, purpose, category, description, visibility, join_policy, scope, owner_id, safety_guidance)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'local', $8, $9)
       RETURNING id`,
      [
        options.name,
        options.slug,
        "Neighbours keeping the lake clean and welcoming.",
        "Community",
        "A seeded test Zone where neighbours organise lake clean-ups and safety walks together.",
        options.visibility ?? "public",
        options.joinPolicy ?? "open",
        ownerId,
        "Meet in public places, tell a friend where you are going and report anything unsafe.",
      ],
    );
    const id = inserted.rows[0].id;
    this.zoneIds.push(id);
    const isOnline = options.lat === null || options.lat === undefined;
    await client.query(
      `INSERT INTO zone_locations (zone_id, is_online, area_label, country_code, lat_coarse, lng_coarse)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id,
        isOnline,
        isOnline ? null : (options.areaLabel ?? "Bengaluru"),
        isOnline ? null : (options.countryCode ?? "IN"),
        isOnline ? null : (options.lat ?? null),
        isOnline ? null : (options.lng ?? null),
      ],
    );
    await client.query(
      `INSERT INTO zone_rules (zone_id, position, title, body, created_by)
       VALUES ($1, 0, $2, $3, $4)`,
      [
        id,
        "Be respectful",
        "Treat every member with respect and never share private addresses.",
        ownerId,
      ],
    );
    await client.query(
      `INSERT INTO zone_members (zone_id, user_id, role) VALUES ($1, $2, 'owner')`,
      [id, ownerId],
    );
    return { id, slug: options.slug, name: options.name };
  }

  async createActivity(
    zoneId: string,
    hostId: string,
    options: { title: string; exactVenueName: string; capacity?: number | null },
  ): Promise<SeededActivity> {
    const client = this.requireClient();
    const start = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO activities
         (zone_id, created_by, title, description, format, start_at, end_at, timezone, capacity,
          category, accessibility, safety_notes, cancellation_policy, venue_visibility, status)
       VALUES ($1, $2, $3, $4, 'offline', $5, $6, 'UTC', $7, 'Environment', ARRAY['step_free'],
               $8, $9, 'rsvp', 'published')
       RETURNING id`,
      [
        zoneId,
        hostId,
        options.title,
        "We will clean the east shore together and sort recyclables at the park gate.",
        start.toISOString(),
        end.toISOString(),
        options.capacity ?? 5,
        "Wear closed shoes, bring drinking water and stay away from the water edge at all times.",
        "Cancelled if heavy rain is forecast; updates are posted here.",
      ],
    );
    const id = inserted.rows[0].id;
    this.activityIds.push(id);
    await client.query(
      `INSERT INTO activity_locations
         (activity_id, area_label, country_code, lat_coarse, lng_coarse, exact_venue_name, exact_venue_address)
       VALUES ($1, 'Bengaluru', 'IN', 12.97, 77.59, $2, $3)`,
      [id, options.exactVenueName, "East gate, lakeside park"],
    );
    return { id, title: options.title, exactVenueName: options.exactVenueName };
  }

  async query<T extends Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const result = await this.requireClient().query<T>(text, params);
    return result.rows;
  }

  async cleanup(): Promise<void> {
    const client = this.client;
    if (!client) return;
    this.client = null;
    const userIds = this.userIds;
    const zoneIds = this.zoneIds;
    const activityIds = this.activityIds;
    try {
      if (userIds.length > 0 || zoneIds.length > 0) {
        await client.query(
          "DELETE FROM activities WHERE created_by = ANY($1::uuid[]) OR zone_id = ANY($2::uuid[])",
          [userIds, zoneIds],
        );
        await client.query("DELETE FROM uploaded_assets WHERE owner_user_id = ANY($1::uuid[])", [
          userIds,
        ]);
        await client.query(
          "DELETE FROM zones WHERE owner_id = ANY($1::uuid[]) OR id = ANY($2::uuid[])",
          [userIds, zoneIds],
        );
        await deleteAuditLogsForTest(client, userIds);
        await client.query(
          `DELETE FROM job_outbox
           WHERE payload->>'userId' = ANY($1::text[])
              OR payload->>'zoneId' = ANY($2::text[])
              OR payload->>'activityId' = ANY($3::text[])`,
          [userIds, zoneIds, activityIds],
        );
        for (const userId of userIds) {
          await client.query("DELETE FROM rate_limits WHERE key LIKE '%' || $1 || '%'", [userId]);
        }
        await client.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [userIds]);
      }
    } finally {
      await client.end();
    }
  }
}

export async function signInAs(
  context: BrowserContext,
  baseURL: string,
  user: SeededUser,
): Promise<void> {
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: user.sessionToken,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

export async function newSignedInPage(
  browser: Browser,
  baseURL: string,
  user: SeededUser,
  options: {
    geolocation?: { latitude: number; longitude: number };
    timezoneId?: string;
  } = {},
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL,
    ...(options.geolocation
      ? { geolocation: options.geolocation, permissions: ["geolocation"] }
      : {}),
    ...(options.timezoneId ? { timezoneId: options.timezoneId } : {}),
  });
  await signInAs(context, baseURL, user);
  const page = await context.newPage();
  // First hits compile routes in `next dev`; keep action/navigation waits generous.
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(90_000);
  return { context, page };
}
