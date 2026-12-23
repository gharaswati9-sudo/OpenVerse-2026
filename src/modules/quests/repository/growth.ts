import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { XpRow, BadgeAwardRow, PortfolioRow } from "./types";

export async function getPlatformRole(userId: string): Promise<string | null> {
  const result = await query<{ platform_role: string }>(
    "SELECT platform_role FROM users WHERE id = $1",
    [userId],
  );
  return result.rows[0]?.platform_role ?? null;
}

export async function listUserXp(userId: string, questId?: string): Promise<XpRow[]> {
  const result = questId
    ? await query<XpRow>(
        `SELECT id, amount, reason, source_type, source_id, idempotency_key, created_at
         FROM xp_transactions WHERE user_id = $1 AND source_id = $2
         ORDER BY created_at DESC LIMIT 50`,
        [userId, questId],
      )
    : await query<XpRow>(
        `SELECT id, amount, reason, source_type, source_id, idempotency_key, created_at
         FROM xp_transactions WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 50`,
        [userId],
      );
  return result.rows;
}

export async function getUserXpTotal(userId: string): Promise<number> {
  const result = await query<{ total: number }>(
    "SELECT COALESCE(SUM(amount), 0)::int AS total FROM xp_transactions WHERE user_id = $1",
    [userId],
  );
  return result.rows[0]?.total ?? 0;
}

export async function listUserBadges(userId: string, questId?: string): Promise<BadgeAwardRow[]> {
  const result = questId
    ? await query<BadgeAwardRow>(
        `SELECT b.key, b.name, b.description, ba.awarded_at, ba.source_id
         FROM badge_awards ba JOIN badges b ON b.id = ba.badge_id
         WHERE ba.user_id = $1 AND ba.source_id = $2
         ORDER BY ba.awarded_at DESC LIMIT 30`,
        [userId, questId],
      )
    : await query<BadgeAwardRow>(
        `SELECT b.key, b.name, b.description, ba.awarded_at, ba.source_id
         FROM badge_awards ba JOIN badges b ON b.id = ba.badge_id
         WHERE ba.user_id = $1
         ORDER BY ba.awarded_at DESC LIMIT 30`,
        [userId],
      );
  return result.rows;
}

export async function listUserPortfolio(userId: string, questId?: string): Promise<PortfolioRow[]> {
  const result = questId
    ? await query<PortfolioRow>(
        `SELECT id, title, individual_contribution, quest_instance_id, submission_id, created_at
         FROM portfolio_items WHERE user_id = $1 AND quest_instance_id = $2
         ORDER BY created_at DESC LIMIT 30`,
        [userId, questId],
      )
    : await query<PortfolioRow>(
        `SELECT id, title, individual_contribution, quest_instance_id, submission_id, created_at
         FROM portfolio_items WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 30`,
        [userId],
      );
  return result.rows;
}

export async function findMemberRole(
  client: PoolClient,
  zoneId: string,
  userId: string,
): Promise<string | null> {
  const result = await client.query<{ role: string }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0]?.role ?? null;
}

export interface AssetLinkRow {
  parent_id: string;
  asset_id: string;
  provider_public_id: string;
}

export async function listProblemAssets(problemIds: string[]): Promise<AssetLinkRow[]> {
  if (problemIds.length === 0) return [];
  const result = await query<AssetLinkRow>(
    `SELECT pa.problem_id AS parent_id, ua.id AS asset_id, ua.provider_public_id
     FROM problem_assets pa
     JOIN uploaded_assets ua ON ua.id = pa.uploaded_asset_id
     WHERE pa.problem_id = ANY($1::uuid[]) AND ua.status = 'completed'
     ORDER BY pa.position ASC`,
    [problemIds],
  );
  return result.rows;
}

export async function listSubmissionAssets(submissionIds: string[]): Promise<AssetLinkRow[]> {
  if (submissionIds.length === 0) return [];
  const result = await query<AssetLinkRow>(
    `SELECT sa.submission_id AS parent_id, ua.id AS asset_id, ua.provider_public_id
     FROM submission_assets sa
     JOIN uploaded_assets ua ON ua.id = sa.uploaded_asset_id
     WHERE sa.submission_id = ANY($1::uuid[]) AND ua.status = 'completed'
     ORDER BY sa.position ASC`,
    [submissionIds],
  );
  return result.rows;
}
