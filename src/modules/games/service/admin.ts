import "server-only";
import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import { isUniqueViolation, writeAudit } from "@/modules/shared/events";
import * as repository from "@/modules/games/repository";
import type { GamePatch } from "@/modules/games/repository";
import { createGameAdminSchema, updateGameAdminSchema } from "@/modules/games/schema";
import type { GameSummary } from "@/modules/games/types";
import { invalidInput, requirePlatformAdmin, enforceRateLimit } from "./shared";
import { mapGame } from "./mappers";
import { getConfigErrors } from "./config";

export async function listAdminGames(userId: string): Promise<GameSummary[]> {
  await requirePlatformAdmin(userId);
  const rows = await repository.listGames(false);
  return rows.map(mapGame);
}

export async function createAdminGame(userId: string, raw: unknown): Promise<GameSummary> {
  await requirePlatformAdmin(userId);
  const parsed = createGameAdminSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  await enforceRateLimit("adminConfig", `adminConfig:${userId}`);

  const errors = getConfigErrors(input.gameType, input.config);
  if (errors) {
    throw new AppError("INVALID_INPUT", "Please check the game configuration.", 422, {
      config: errors,
    });
  }

  try {
    const created = await withTransaction(async (client) => {
      const row = await repository.insertGame(
        client,
        {
          slug: input.slug,
          name: input.name,
          description: input.description,
          rules: input.rules,
          gameType: input.gameType,
          difficulty: input.difficulty,
          config: input.config,
          active: input.active,
          sortOrder: input.sortOrder,
        },
        userId,
      );
      await writeAudit(client, {
        actorUserId: userId,
        action: "game.created",
        entityType: "game",
        entityId: row.id,
        metadata: {
          slug: row.slug,
          gameType: row.game_type,
          active: row.active,
          sortOrder: row.sort_order,
        },
      });
      return row;
    });
    return mapGame(created);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("SLUG_TAKEN", "That slug is already in use.", 409, {
        slug: ["That slug is already in use."],
      });
    }
    throw error;
  }
}

export async function updateAdminGame(
  userId: string,
  gameId: string,
  raw: unknown,
): Promise<GameSummary> {
  await requirePlatformAdmin(userId);
  if (!repository.isUuid(gameId)) throw new NotFoundError("Game not found.");
  const parsed = updateGameAdminSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  await enforceRateLimit("adminConfig", `adminConfig:${userId}`);

  const existing = await repository.findGameById(gameId);
  if (!existing) throw new NotFoundError("Game not found.");

  const nextGameType = input.gameType ?? existing.game_type;
  const nextConfig = input.config ?? existing.config;
  const errors = getConfigErrors(nextGameType, nextConfig);
  if (errors) {
    throw new AppError("INVALID_INPUT", "Please check the game configuration.", 422, {
      config: errors,
    });
  }

  const patch: GamePatch = {};
  if (input.slug !== undefined) patch.slug = input.slug;
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.rules !== undefined) patch.rules = input.rules;
  if (input.gameType !== undefined) patch.game_type = input.gameType;
  if (input.difficulty !== undefined) patch.difficulty = input.difficulty;
  if (input.config !== undefined) patch.config = input.config;
  if (input.active !== undefined) patch.active = input.active;
  if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;

  try {
    const updated = await withTransaction(async (client) => {
      const row = await repository.updateGame(client, gameId, patch);
      if (!row) throw new NotFoundError("Game not found.");
      await writeAudit(client, {
        actorUserId: userId,
        action: "game.updated",
        entityType: "game",
        entityId: gameId,
        metadata: {
          changedFields: Object.keys(patch),
          version: row.version,
          previousVersion: existing.version,
        },
      });
      return row;
    });
    return mapGame(updated);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("SLUG_TAKEN", "That slug is already in use.", 409, {
        slug: ["That slug is already in use."],
      });
    }
    throw error;
  }
}
