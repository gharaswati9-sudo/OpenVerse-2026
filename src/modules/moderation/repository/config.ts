import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { toIso, toRequiredIso, asObject } from "./shared";

// ---------------------------------------------------------------------------
// Admin configuration
// ---------------------------------------------------------------------------

export interface PlatformCategoryRecord {
  id: string;
  kind: "zone" | "problem" | "quest" | "game";
  value: string;
  label: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface CategoryRow {
  id: string;
  kind: "zone" | "problem" | "quest" | "game";
  value: string;
  label: string;
  active: boolean;
  sort_order: number;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapCategory(row: CategoryRow): PlatformCategoryRecord {
  return {
    id: row.id,
    kind: row.kind,
    value: row.value,
    label: row.label,
    active: row.active,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: toRequiredIso(row.created_at),
    updatedAt: toRequiredIso(row.updated_at),
  };
}

export async function listCategories(): Promise<PlatformCategoryRecord[]> {
  const result = await query<CategoryRow>(
    `SELECT id, kind, value, label, active, sort_order, created_at, updated_at
     FROM platform_categories
     ORDER BY kind ASC, sort_order ASC, label ASC`,
  );
  return result.rows.map(mapCategory);
}

export async function findCategoryById(id: string): Promise<PlatformCategoryRecord | null> {
  const result = await query<CategoryRow>(
    `SELECT id, kind, value, label, active, sort_order, created_at, updated_at
     FROM platform_categories WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapCategory(row) : null;
}

export async function insertCategory(
  client: PoolClient,
  input: {
    kind: "zone" | "problem" | "quest" | "game";
    value: string;
    label: string;
    active: boolean;
    sortOrder: number;
    createdBy: string;
  },
): Promise<PlatformCategoryRecord> {
  const result = await client.query<CategoryRow>(
    `INSERT INTO platform_categories (kind, value, label, active, sort_order, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, kind, value, label, active, sort_order, created_at, updated_at`,
    [input.kind, input.value, input.label, input.active, input.sortOrder, input.createdBy],
  );
  return mapCategory(result.rows[0]);
}

export async function updateCategoryRecord(
  client: PoolClient,
  id: string,
  input: {
    kind: "zone" | "problem" | "quest" | "game";
    value: string;
    label: string;
    active: boolean;
    sortOrder: number;
  },
): Promise<PlatformCategoryRecord | null> {
  const result = await client.query<CategoryRow>(
    `UPDATE platform_categories
     SET kind = $2, value = $3, label = $4, active = $5, sort_order = $6
     WHERE id = $1
     RETURNING id, kind, value, label, active, sort_order, created_at, updated_at`,
    [id, input.kind, input.value, input.label, input.active, input.sortOrder],
  );
  const row = result.rows[0];
  return row ? mapCategory(row) : null;
}

export interface BadgeDefinitionRecord {
  id: string;
  key: string;
  version: number;
  name: string;
  description: string;
  criteria: Record<string, unknown>;
  evidenceRequired: boolean;
  active: boolean;
  createdBy: string | null;
  createdAt: string;
}

interface BadgeRow {
  id: string;
  key: string;
  version: number;
  name: string;
  description: string;
  criteria: unknown;
  evidence_required: boolean;
  active: boolean;
  created_by: string | null;
  created_at: Date | string;
}

function mapBadge(row: BadgeRow): BadgeDefinitionRecord {
  return {
    id: row.id,
    key: row.key,
    version: Number(row.version),
    name: row.name,
    description: row.description,
    criteria: asObject(row.criteria),
    evidenceRequired: row.evidence_required,
    active: row.active,
    createdBy: row.created_by,
    createdAt: toRequiredIso(row.created_at),
  };
}

export async function listBadges(): Promise<BadgeDefinitionRecord[]> {
  const result = await query<BadgeRow>(
    `SELECT id, key, version, name, description, criteria, evidence_required, active,
            created_by, created_at
     FROM badge_definitions
     ORDER BY key ASC, version DESC`,
  );
  return result.rows.map(mapBadge);
}

export async function findBadgeById(id: string): Promise<BadgeDefinitionRecord | null> {
  const result = await query<BadgeRow>(
    `SELECT id, key, version, name, description, criteria, evidence_required, active,
            created_by, created_at
     FROM badge_definitions WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapBadge(row) : null;
}

export async function insertBadgeVersion(
  client: PoolClient,
  input: {
    key: string;
    name: string;
    description: string;
    criteria: Record<string, unknown>;
    evidenceRequired: boolean;
    createdBy: string;
  },
): Promise<BadgeDefinitionRecord> {
  const versionResult = await client.query<{ next_version: number }>(
    `SELECT COALESCE(MAX(version), 0) + 1 AS next_version
     FROM badge_definitions WHERE key = $1`,
    [input.key],
  );
  const version = Number(versionResult.rows[0]?.next_version ?? 1);
  await client.query("UPDATE badge_definitions SET active = false WHERE key = $1", [input.key]);
  const result = await client.query<BadgeRow>(
    `INSERT INTO badge_definitions
       (key, version, name, description, criteria, evidence_required, active, created_by)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, true, $7)
     RETURNING id, key, version, name, description, criteria, evidence_required, active,
               created_by, created_at`,
    [
      input.key,
      version,
      input.name,
      input.description,
      JSON.stringify(input.criteria),
      input.evidenceRequired,
      input.createdBy,
    ],
  );
  return mapBadge(result.rows[0]);
}

export async function setBadgeActive(
  client: PoolClient,
  id: string,
  active: boolean,
): Promise<BadgeDefinitionRecord | null> {
  const result = await client.query<BadgeRow>(
    `UPDATE badge_definitions SET active = $2 WHERE id = $1
     RETURNING id, key, version, name, description, criteria, evidence_required, active,
               created_by, created_at`,
    [id, active],
  );
  const row = result.rows[0];
  return row ? mapBadge(row) : null;
}

export interface QuestTemplateRecord {
  id: string;
  key: string;
  title: string;
  description: string;
  defaults: Record<string, unknown>;
  active: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface QuestTemplateRow {
  id: string;
  key: string;
  title: string;
  description: string;
  defaults: unknown;
  active: boolean;
  created_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapTemplate(row: QuestTemplateRow): QuestTemplateRecord {
  return {
    id: row.id,
    key: row.key,
    title: row.title,
    description: row.description,
    defaults: asObject(row.defaults),
    active: row.active,
    createdBy: row.created_by,
    createdAt: toRequiredIso(row.created_at),
    updatedAt: toRequiredIso(row.updated_at),
  };
}

export async function listQuestTemplates(): Promise<QuestTemplateRecord[]> {
  const result = await query<QuestTemplateRow>(
    `SELECT id, key, title, description, defaults, active, created_by, created_at, updated_at
     FROM platform_quest_templates
     ORDER BY active DESC, title ASC`,
  );
  return result.rows.map(mapTemplate);
}

export async function findQuestTemplateById(id: string): Promise<QuestTemplateRecord | null> {
  const result = await query<QuestTemplateRow>(
    `SELECT id, key, title, description, defaults, active, created_by, created_at, updated_at
     FROM platform_quest_templates WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapTemplate(row) : null;
}

export async function insertQuestTemplate(
  client: PoolClient,
  input: {
    key: string;
    title: string;
    description: string;
    defaults: Record<string, unknown>;
    active: boolean;
    createdBy: string;
  },
): Promise<QuestTemplateRecord> {
  const result = await client.query<QuestTemplateRow>(
    `INSERT INTO platform_quest_templates
       (key, title, description, defaults, active, created_by)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6)
     RETURNING id, key, title, description, defaults, active, created_by, created_at, updated_at`,
    [
      input.key,
      input.title,
      input.description,
      JSON.stringify(input.defaults),
      input.active,
      input.createdBy,
    ],
  );
  return mapTemplate(result.rows[0]);
}

export async function updateQuestTemplateRecord(
  client: PoolClient,
  id: string,
  input: {
    title: string;
    description: string;
    defaults: Record<string, unknown>;
    active: boolean;
  },
): Promise<QuestTemplateRecord | null> {
  const result = await client.query<QuestTemplateRow>(
    `UPDATE platform_quest_templates
     SET title = $2, description = $3, defaults = $4::jsonb, active = $5
     WHERE id = $1
     RETURNING id, key, title, description, defaults, active, created_by, created_at, updated_at`,
    [id, input.title, input.description, JSON.stringify(input.defaults), input.active],
  );
  const row = result.rows[0];
  return row ? mapTemplate(row) : null;
}

export interface FeatureFlagRecord {
  key: string;
  enabled: boolean;
  description: string;
  updatedBy: string | null;
  updatedAt: string;
}

export async function listFeatureFlags(): Promise<FeatureFlagRecord[]> {
  const result = await query<{
    key: string;
    enabled: boolean;
    description: string;
    updated_by: string | null;
    updated_at: Date | string;
  }>(
    `SELECT key, enabled, description, updated_by, updated_at
     FROM feature_flags ORDER BY key ASC`,
  );
  return result.rows.map((row) => ({
    key: row.key,
    enabled: row.enabled,
    description: row.description,
    updatedBy: row.updated_by,
    updatedAt: toRequiredIso(row.updated_at),
  }));
}

export async function upsertFeatureFlagRecord(
  client: PoolClient,
  input: { key: string; enabled: boolean; description: string; updatedBy: string },
): Promise<FeatureFlagRecord> {
  const result = await client.query<{
    key: string;
    enabled: boolean;
    description: string;
    updated_by: string | null;
    updated_at: Date | string;
  }>(
    `INSERT INTO feature_flags (key, enabled, description, updated_by)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (key) DO UPDATE
       SET enabled = EXCLUDED.enabled,
           description = EXCLUDED.description,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()
     RETURNING key, enabled, description, updated_by, updated_at`,
    [input.key, input.enabled, input.description, input.updatedBy],
  );
  const row = result.rows[0];
  return {
    key: row.key,
    enabled: row.enabled,
    description: row.description,
    updatedBy: row.updated_by,
    updatedAt: toRequiredIso(row.updated_at),
  };
}

export interface AnnouncementRecord {
  id: string;
  body: string;
  tone: "info" | "warning" | "success";
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AnnouncementRow {
  id: string;
  body: string;
  tone: "info" | "warning" | "success";
  active: boolean;
  starts_at: Date | string | null;
  ends_at: Date | string | null;
  created_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapAnnouncement(row: AnnouncementRow): AnnouncementRecord {
  return {
    id: row.id,
    body: row.body,
    tone: row.tone,
    active: row.active,
    startsAt: toIso(row.starts_at),
    endsAt: toIso(row.ends_at),
    createdBy: row.created_by,
    createdAt: toRequiredIso(row.created_at),
    updatedAt: toRequiredIso(row.updated_at),
  };
}

export async function listAnnouncements(): Promise<AnnouncementRecord[]> {
  const result = await query<AnnouncementRow>(
    `SELECT id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at
     FROM announcements
     ORDER BY created_at DESC`,
  );
  return result.rows.map(mapAnnouncement);
}

export async function listActiveAnnouncements(): Promise<AnnouncementRecord[]> {
  const result = await query<AnnouncementRow>(
    `SELECT id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at
     FROM announcements
     WHERE active = true
       AND (starts_at IS NULL OR starts_at <= now())
       AND (ends_at IS NULL OR ends_at > now())
     ORDER BY created_at DESC
     LIMIT 5`,
  );
  return result.rows.map(mapAnnouncement);
}

export async function findAnnouncementById(id: string): Promise<AnnouncementRecord | null> {
  const result = await query<AnnouncementRow>(
    `SELECT id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at
     FROM announcements WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapAnnouncement(row) : null;
}

export async function insertAnnouncement(
  client: PoolClient,
  input: {
    body: string;
    tone: "info" | "warning" | "success";
    active: boolean;
    startsAt: string | null;
    endsAt: string | null;
    createdBy: string;
  },
): Promise<AnnouncementRecord> {
  const result = await client.query<AnnouncementRow>(
    `INSERT INTO announcements (body, tone, active, starts_at, ends_at, created_by)
     VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6)
     RETURNING id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at`,
    [input.body, input.tone, input.active, input.startsAt, input.endsAt, input.createdBy],
  );
  return mapAnnouncement(result.rows[0]);
}

export async function updateAnnouncementRecord(
  client: PoolClient,
  id: string,
  input: {
    body: string;
    tone: "info" | "warning" | "success";
    active: boolean;
    startsAt: string | null;
    endsAt: string | null;
  },
): Promise<AnnouncementRecord | null> {
  const result = await client.query<AnnouncementRow>(
    `UPDATE announcements
     SET body = $2, tone = $3, active = $4, starts_at = $5::timestamptz, ends_at = $6::timestamptz
     WHERE id = $1
     RETURNING id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at`,
    [id, input.body, input.tone, input.active, input.startsAt, input.endsAt],
  );
  const row = result.rows[0];
  return row ? mapAnnouncement(row) : null;
}
