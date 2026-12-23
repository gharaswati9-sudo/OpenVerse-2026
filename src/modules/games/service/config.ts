import "server-only";
import { AppError } from "@/lib/errors";
import { validateGameConfig, type GameType } from "@/modules/games/engines";

export function getConfigErrors(gameType: GameType, config: unknown): string[] | null {
  const result = validateGameConfig(gameType, config);
  if (result.valid) return null;
  return result.errors.length > 0 ? result.errors : ["Invalid game configuration."];
}

export function assertConfigOrThrow(
  gameType: GameType,
  config: unknown,
  code = "GAME_CONFIG_INVALID",
): void {
  const errors = getConfigErrors(gameType, config);
  if (errors) {
    throw new AppError(code, "This game's configuration is invalid.", 409, { config: errors });
  }
}
