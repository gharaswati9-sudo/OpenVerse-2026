import "server-only";
import type { PoolClient } from "pg";
import { query, withTransaction } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  DEFAULT_FIELD_VISIBILITY,
  PROFILE_FIELDS,
  type PlatformRole,
  type ProfileField,
  type ProfileVisibility,
} from "@/lib/permissions";
import type {
  OnboardingInput,
  ProfileLink,
  ProfileUpdateInput,
  UserSkill,
} from "@/modules/users/schema";

export interface UserRecord {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  username: string | null;
  displayName: string | null;
  bio: string | null;
  cityLabel: string | null;
  links: ProfileLink[];
  ageConfirmedAt: string | null;
  onboardedAt: string | null;
  platformRole: PlatformRole;
  createdAt: string;
}

export interface SkillRecord {
  name: string;
  slug: string;
}

interface UserRow {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  city_label: string | null;
  links: unknown;
  age_confirmed_at: Date | string | null;
  onboarded_at: Date | string | null;
  platform_role: PlatformRole;
  created_at: Date | string;
}

const USER_COLUMNS = `id, name, email, image, username, display_name, bio, city_label, links,
  age_confirmed_at, onboarded_at, platform_role, created_at`;

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function normalizeLinks(value: unknown): ProfileLink[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is { label: string; url: string } =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as { label?: unknown }).label === "string" &&
        typeof (item as { url?: unknown }).url === "string",
    )
    .map((item) => ({ label: item.label, url: item.url }));
}

function mapUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    image: row.image,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    cityLabel: row.city_label,
    links: normalizeLinks(row.links),
    ageConfirmedAt: toIso(row.age_confirmed_at),
    onboardedAt: toIso(row.onboarded_at),
    platformRole: row.platform_role,
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: string }).code === "23505"
  );
}

function usernameTakenError(): AppError {
  return new AppError("USERNAME_TAKEN", "That username is already taken.", 409, {
    username: ["That username is already taken."],
  });
}

async function replaceInterests(client: PoolClient, userId: string, interests: string[]) {
  await client.query("DELETE FROM user_interests WHERE user_id = $1", [userId]);
  for (const interest of interests) {
    await client.query(
      "INSERT INTO user_interests (user_id, interest) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [userId, interest],
    );
  }
}

async function replaceSkills(client: PoolClient, userId: string, skills: UserSkill[]) {
  await client.query("DELETE FROM user_skills WHERE user_id = $1", [userId]);
  for (const skill of skills) {
    const found = await client.query<{ id: string }>("SELECT id FROM skills WHERE name = $1", [
      skill.name,
    ]);
    const skillRow = found.rows[0];
    if (!skillRow) {
      throw new AppError("INVALID_SKILL", `Unknown skill: ${skill.name}.`, 422, {
        skills: [`Unknown skill: ${skill.name}.`],
      });
    }
    await client.query(
      `INSERT INTO user_skills (user_id, skill_id, level)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, skill_id) DO UPDATE SET level = EXCLUDED.level`,
      [userId, skillRow.id, skill.level],
    );
  }
}

export async function findUserById(userId: string): Promise<UserRecord | null> {
  const result = await query<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [userId]);
  const row = result.rows[0];
  return row ? mapUser(row) : null;
}

export async function findUserByUsername(username: string): Promise<UserRecord | null> {
  const result = await query<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE username = $1`, [
    username,
  ]);
  const row = result.rows[0];
  return row ? mapUser(row) : null;
}

export async function isUsernameTaken(username: string, excludeUserId?: string): Promise<boolean> {
  const result = excludeUserId
    ? await query<{ id: string }>("SELECT id FROM users WHERE username = $1 AND id <> $2", [
        username,
        excludeUserId,
      ])
    : await query<{ id: string }>("SELECT id FROM users WHERE username = $1", [username]);
  return result.rowCount !== 0;
}

export async function saveOnboarding(userId: string, input: OnboardingInput): Promise<UserRecord> {
  try {
    return await withTransaction(async (client) => {
      const updated = await client.query<UserRow>(
        `UPDATE users
         SET display_name = $2,
             username = $3,
             city_label = $4,
             age_confirmed_at = COALESCE(age_confirmed_at, now()),
             onboarded_at = now()
         WHERE id = $1
         RETURNING ${USER_COLUMNS}`,
        [userId, input.displayName, input.username, input.cityLabel ?? null],
      );
      const row = updated.rows[0];
      if (!row) {
        throw new AppError("ACCOUNT_NOT_FOUND", "Account not found.", 404);
      }
      await replaceInterests(client, userId, input.interests);
      await replaceSkills(client, userId, input.skills);
      return mapUser(row);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw usernameTakenError();
    throw error;
  }
}

export async function updateProfile(
  userId: string,
  input: ProfileUpdateInput,
): Promise<UserRecord> {
  return withTransaction(async (client) => {
    const updated = await client.query<UserRow>(
      `UPDATE users
       SET display_name = $2,
           bio = $3,
           city_label = $4,
           links = $5::jsonb
       WHERE id = $1
       RETURNING ${USER_COLUMNS}`,
      [
        userId,
        input.displayName,
        input.bio ?? null,
        input.cityLabel ?? null,
        JSON.stringify(input.links),
      ],
    );
    const row = updated.rows[0];
    if (!row) {
      throw new AppError("ACCOUNT_NOT_FOUND", "Account not found.", 404);
    }
    await replaceInterests(client, userId, input.interests);
    await replaceSkills(client, userId, input.skills);
    return mapUser(row);
  });
}

export async function updatePrivacySettings(
  userId: string,
  updates: Partial<Record<ProfileField, ProfileVisibility>>,
): Promise<void> {
  const entries = PROFILE_FIELDS.filter((field) => updates[field] !== undefined);
  if (entries.length === 0) return;
  await withTransaction(async (client) => {
    for (const field of entries) {
      await client.query(
        `INSERT INTO user_privacy_settings (user_id, field, visibility)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, field) DO UPDATE
         SET visibility = EXCLUDED.visibility, updated_at = now()`,
        [userId, field, updates[field]],
      );
    }
  });
}

export async function getPrivacySettings(
  userId: string,
): Promise<Record<ProfileField, ProfileVisibility>> {
  const result = await query<{ field: ProfileField; visibility: ProfileVisibility }>(
    "SELECT field, visibility FROM user_privacy_settings WHERE user_id = $1",
    [userId],
  );
  const settings = { ...DEFAULT_FIELD_VISIBILITY };
  for (const row of result.rows) {
    if (PROFILE_FIELDS.includes(row.field)) {
      settings[row.field] = row.visibility;
    }
  }
  return settings;
}

export async function updateUsername(userId: string, username: string): Promise<UserRecord> {
  try {
    return await withTransaction(async (client) => {
      const previous = await client.query<{ username: string | null }>(
        "SELECT username FROM users WHERE id = $1 FOR UPDATE",
        [userId],
      );
      const oldUsername = previous.rows[0]?.username ?? null;
      const updated = await client.query<UserRow>(
        `UPDATE users SET username = $2 WHERE id = $1 RETURNING ${USER_COLUMNS}`,
        [userId, username],
      );
      const row = updated.rows[0];
      if (!row) {
        throw new AppError("ACCOUNT_NOT_FOUND", "Account not found.", 404);
      }
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'user.username_changed', 'user', $1, $2::jsonb)`,
        [userId, JSON.stringify({ oldUsername, newUsername: username })],
      );
      return mapUser(row);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw usernameTakenError();
    throw error;
  }
}

/** First Zone (non-deleted) that both users belong to, if any. */
export async function findSharedZone(
  viewerId: string,
  otherUserId: string,
): Promise<{ slug: string; name: string } | null> {
  const result = await query<{ slug: string; name: string }>(
    `SELECT z.slug, z.name
     FROM zone_members mine
     JOIN zone_members theirs ON theirs.zone_id = mine.zone_id AND theirs.user_id = $2
     JOIN zones z ON z.id = mine.zone_id
     WHERE mine.user_id = $1 AND z.deleted_at IS NULL
     ORDER BY mine.joined_at ASC
     LIMIT 1`,
    [viewerId, otherUserId],
  );
  return result.rows[0] ?? null;
}

export async function listInterests(userId: string): Promise<string[]> {
  const result = await query<{ interest: string }>(
    "SELECT interest FROM user_interests WHERE user_id = $1 ORDER BY interest",
    [userId],
  );
  return result.rows.map((row) => row.interest);
}

export async function listUserSkills(userId: string): Promise<UserSkill[]> {
  const result = await query<{ name: string; level: UserSkill["level"] }>(
    `SELECT s.name, us.level
     FROM user_skills us
     JOIN skills s ON s.id = us.skill_id
     WHERE us.user_id = $1
     ORDER BY s.name`,
    [userId],
  );
  return result.rows;
}

export async function listSkills(): Promise<SkillRecord[]> {
  const result = await query<SkillRecord>("SELECT name, slug FROM skills ORDER BY name");
  return result.rows;
}
