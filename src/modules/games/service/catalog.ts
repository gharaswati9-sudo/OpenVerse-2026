import "server-only";
import * as repository from "@/modules/games/repository";
import type { GameSummary, ManagedZoneOption } from "@/modules/games/types";
import { isPlatformAdmin, getPlatformRole } from "./shared";
import type { PlatformRole } from "./shared";
import { mapGame } from "./mappers";
import { getConfigErrors } from "./config";

export async function getViewerPlatformRole(userId: string): Promise<PlatformRole> {
  return getPlatformRole(userId);
}

export async function listActiveGames(): Promise<GameSummary[]> {
  const rows = await repository.listGames(true);
  const valid: GameSummary[] = [];
  for (const row of rows) {
    if (getConfigErrors(row.game_type, row.config)) continue;
    valid.push(mapGame(row));
  }
  return valid;
}

export async function getActiveGameBySlug(slug: string): Promise<GameSummary | null> {
  const row = await repository.findGameBySlug(slug.trim().toLowerCase());
  if (!row || !row.active) return null;
  return mapGame(row);
}

export async function listManageableZones(
  userId: string,
): Promise<{ zones: ManagedZoneOption[]; isPlatformAdmin: boolean }> {
  const admin = isPlatformAdmin(await repository.getPlatformRole(userId));
  const zones = await repository.listManageableZones(userId, admin);
  return { zones, isPlatformAdmin: admin };
}
