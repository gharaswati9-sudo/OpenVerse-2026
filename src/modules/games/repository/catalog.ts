import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { GameType } from "@/modules/games/engines";
import type { GameDifficulty } from "@/modules/games/types";
import { isUuid } from "./shared";
import type { GameRow } from "./types";
import { GAME_COLUMNS } from "./sql";

// ---------------------------------------------------------------------------
// Game catalog
// ---------------------------------------------------------------------------

export async function listGames(activeOnly: boolean): Promise<GameRow[]> {
  const result = await query<GameRow>(
    `SELECT ${GAME_COLUMNS}
     FROM games
     ${activeOnly ? "WHERE active = true" : ""}
     ORDER BY sort_order ASC, name ASC`,
  );
  return result.rows;
}

export async function findGameBySlug(slug: string): Promise<GameRow | null> {
  const result = await query<GameRow>(`SELECT ${GAME_COLUMNS} FROM games WHERE slug = $1`, [
    slug.toLowerCase(),
  ]);
  return result.rows[0] ?? null;
}

export async function findGameById(id: string): Promise<GameRow | null> {
  if (!isUuid(id)) return null;
  const result = await query<GameRow>(`SELECT ${GAME_COLUMNS} FROM games WHERE id = $1`, [id]);
  return result.rows[0] ?? null;
}

export async function insertGame(
  client: PoolClient,
  input: {
    slug: string;
    name: string;
    description: string;
    rules: string;
    gameType: GameType;
    difficulty: GameDifficulty;
    config: Record<string, unknown>;
    active: boolean;
    sortOrder: number;
  },
  actorId: string,
): Promise<GameRow> {
  const result = await client.query<GameRow>(
    `INSERT INTO games
       (slug, name, description, rules, game_type, difficulty, config, active, sort_order, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)
     RETURNING ${GAME_COLUMNS}`,
    [
      input.slug,
      input.name,
      input.description,
      input.rules,
      input.gameType,
      input.difficulty,
      JSON.stringify(input.config ?? {}),
      input.active,
      input.sortOrder,
      actorId,
    ],
  );
  return result.rows[0];
}

export interface GamePatch {
  slug?: string;
  name?: string;
  description?: string;
  rules?: string;
  game_type?: GameType;
  difficulty?: GameDifficulty;
  config?: Record<string, unknown>;
  active?: boolean;
  sort_order?: number;
}

export async function updateGame(
  client: PoolClient,
  id: string,
  patch: GamePatch,
): Promise<GameRow | null> {
  const fields: string[] = [];
  const params: unknown[] = [];
  const push = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };
  if (patch.slug !== undefined) fields.push(`slug = ${push(patch.slug)}`);
  if (patch.name !== undefined) fields.push(`name = ${push(patch.name)}`);
  if (patch.description !== undefined) fields.push(`description = ${push(patch.description)}`);
  if (patch.rules !== undefined) fields.push(`rules = ${push(patch.rules)}`);
  if (patch.game_type !== undefined) fields.push(`game_type = ${push(patch.game_type)}`);
  if (patch.difficulty !== undefined) fields.push(`difficulty = ${push(patch.difficulty)}`);
  if (patch.config !== undefined) {
    fields.push(`config = ${push(JSON.stringify(patch.config))}::jsonb`);
  }
  if (patch.active !== undefined) fields.push(`active = ${push(patch.active)}`);
  if (patch.sort_order !== undefined) fields.push(`sort_order = ${push(patch.sort_order)}`);
  if (fields.length === 0) return findGameById(id);
  fields.push("version = version + 1", "updated_at = now()");
  params.push(id);
  const result = await client.query<GameRow>(
    `UPDATE games SET ${fields.join(", ")} WHERE id = $${params.length} RETURNING ${GAME_COLUMNS}`,
    params,
  );
  return result.rows[0] ?? null;
}
