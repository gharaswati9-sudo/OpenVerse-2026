import "server-only";
import { createHash } from "node:crypto";
import { getActiveGameBySlug } from "./catalog";
import { getConfigErrors } from "./config";
import { ensureDailyEvent, listDailyBests } from "../repository/events";
import type { GameSummary } from "../types";

// One stable UUID per game per UTC day, even across simultaneous first visits.
function dailyId(gameId: string, day: string) {
  const hex = createHash("sha256")
    .update("zonbify:daily:" + gameId + ":" + day)
    .digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "8" + hex.slice(13, 16),
    "a" + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
}

export async function openDailyGame(slug: string) {
  if (typeof slug !== "string" || slug.length > 60) return null;
  const game = await getActiveGameBySlug(slug);
  if (!game || getConfigErrors(game.gameType, game.config)) return null;
  const day = new Date().toISOString().slice(0, 10);
  const id = dailyId(game.id, day);
  await ensureDailyEvent(id, game.id, day);
  return id;
}

export async function dailyBests(userId: string, games: GameSummary[]) {
  const day = new Date().toISOString().slice(0, 10);
  const rows = await listDailyBests(
    userId,
    games.map((game) => dailyId(game.id, day)),
  );
  return new Map(rows.map((row) => [row.game_id, row]));
}
