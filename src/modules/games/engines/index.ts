// Pure, deterministic, client-safe quest game engines.
// No server-only imports, no network calls, no external scripts.

import {
  applyMove2048,
  createInitialState2048,
  isCompleted2048,
  maxScore2048,
  normalizeConfig2048,
  score2048,
  validateConfig2048,
} from "./game2048";
import {
  applyMoveMemoryMatch,
  createInitialStateMemoryMatch,
  isCompletedMemoryMatch,
  maxScoreMemoryMatch,
  normalizeConfigMemoryMatch,
  scoreMemoryMatch,
  validateConfigMemoryMatch,
} from "./memoryMatch";
import {
  applyMoveSlidingPuzzle,
  createInitialStateSlidingPuzzle,
  isCompletedSlidingPuzzle,
  maxScoreSlidingPuzzle,
  normalizeConfigSlidingPuzzle,
  scoreSlidingPuzzle,
  validateConfigSlidingPuzzle,
} from "./slidingPuzzle";
import {
  applyMoveTicTacToe,
  createInitialStateTicTacToe,
  isCompletedTicTacToe,
  maxScoreTicTacToe,
  normalizeConfigTicTacToe,
  scoreTicTacToe,
  validateConfigTicTacToe,
} from "./ticTacToe";
import {
  DIRECTION_2048,
  ENGINE_GAME_TYPES,
  MAX_MOVE_LOG_BYTES,
  MAX_MOVE_LOG_ENTRIES,
  MAX_SCORE_LIMIT,
  type ConfigValidationResult,
  type Direction2048,
  type GameConfig,
  type GameMove,
  type GameState,
  type GameType,
  type RawGameConfig,
  type ReplayResult,
} from "./types";

export {
  DIRECTION_2048,
  ENGINE_GAME_TYPES,
  MAX_MOVE_LOG_BYTES,
  MAX_MOVE_LOG_ENTRIES,
  MAX_SCORE_LIMIT,
};
export type {
  Config2048,
  ConfigMemoryMatch,
  ConfigSlidingPuzzle,
  ConfigTicTacToe,
  ConfigValidationResult,
  Direction2048,
  GameConfig,
  GameMove,
  GameState,
  GameType,
  MemoryMatchState,
  Move2048,
  MoveMemoryMatch,
  MoveSlidingPuzzle,
  MoveTicTacToe,
  RawGameConfig,
  ReplayResult,
  SlidingPuzzleState,
  TicTacToeState,
} from "./types";
export type { Game2048State } from "./types";
export {
  applyMove2048,
  createInitialState2048,
  isCompleted2048,
  maxScore2048,
  normalizeConfig2048,
  score2048,
  state2048,
  validateConfig2048,
} from "./game2048";
export {
  applyMoveTicTacToe,
  createInitialStateTicTacToe,
  isCompletedTicTacToe,
  maxScoreTicTacToe,
  normalizeConfigTicTacToe,
  scoreTicTacToe,
  stateTicTacToe,
  validateConfigTicTacToe,
} from "./ticTacToe";
export {
  applyMoveSlidingPuzzle,
  createInitialStateSlidingPuzzle,
  isCompletedSlidingPuzzle,
  maxScoreSlidingPuzzle,
  normalizeConfigSlidingPuzzle,
  scoreSlidingPuzzle,
  stateSlidingPuzzle,
  validateConfigSlidingPuzzle,
} from "./slidingPuzzle";
export {
  applyMoveMemoryMatch,
  createInitialStateMemoryMatch,
  isCompletedMemoryMatch,
  maxScoreMemoryMatch,
  normalizeConfigMemoryMatch,
  scoreMemoryMatch,
  stateMemoryMatch,
  validateConfigMemoryMatch,
} from "./memoryMatch";
export { createRng, pickIndex, shuffleWithRng } from "./rng";

export function isGameType(value: unknown): value is GameType {
  return typeof value === "string" && (ENGINE_GAME_TYPES as readonly string[]).includes(value);
}

export function validateGameConfig(gameType: GameType, raw: unknown): ConfigValidationResult {
  const input = raw ?? {};
  const result =
    gameType === "2048"
      ? validateConfig2048(input)
      : gameType === "tic_tac_toe"
        ? validateConfigTicTacToe(input)
        : gameType === "sliding_puzzle"
          ? validateConfigSlidingPuzzle(input)
          : validateConfigMemoryMatch(input);
  if (result.errors.length > 0 || !result.config) {
    return { valid: false, errors: result.errors };
  }
  return { valid: true, config: result.config as unknown as RawGameConfig };
}

export function normalizeGameConfig(gameType: GameType, raw: unknown): GameConfig {
  if (gameType === "2048") return normalizeConfig2048(raw);
  if (gameType === "tic_tac_toe") return normalizeConfigTicTacToe(raw);
  if (gameType === "sliding_puzzle") return normalizeConfigSlidingPuzzle(raw);
  return normalizeConfigMemoryMatch(raw);
}

export function createInitialState(gameType: GameType, config: unknown, seed: string): GameState {
  if (gameType === "2048") {
    return createInitialState2048(normalizeConfig2048(config), seed);
  }
  if (gameType === "tic_tac_toe") {
    return createInitialStateTicTacToe();
  }
  if (gameType === "sliding_puzzle") {
    return createInitialStateSlidingPuzzle(normalizeConfigSlidingPuzzle(config), seed);
  }
  return createInitialStateMemoryMatch(normalizeConfigMemoryMatch(config), seed);
}

export function applyMove(
  gameType: GameType,
  config: unknown,
  seed: string,
  state: GameState,
  move: GameMove,
): GameState | null {
  if (state.type !== gameType) return null;
  if (gameType === "2048" && state.type === "2048") {
    return applyMove2048(normalizeConfig2048(config), seed, state, move);
  }
  if (gameType === "tic_tac_toe" && state.type === "tic_tac_toe") {
    return applyMoveTicTacToe(normalizeConfigTicTacToe(config), seed, state, move);
  }
  if (gameType === "sliding_puzzle" && state.type === "sliding_puzzle") {
    return applyMoveSlidingPuzzle(normalizeConfigSlidingPuzzle(config), state, move);
  }
  if (gameType === "memory_match" && state.type === "memory_match") {
    return applyMoveMemoryMatch(normalizeConfigMemoryMatch(config), state, move);
  }
  return null;
}

export function isCompleted(gameType: GameType, state: GameState): boolean {
  if (gameType === "2048" && state.type === "2048") return isCompleted2048(state);
  if (gameType === "tic_tac_toe" && state.type === "tic_tac_toe") {
    return isCompletedTicTacToe(state);
  }
  if (gameType === "sliding_puzzle" && state.type === "sliding_puzzle") {
    return isCompletedSlidingPuzzle(state);
  }
  if (gameType === "memory_match" && state.type === "memory_match") {
    return isCompletedMemoryMatch(state);
  }
  return false;
}

export function scoreState(gameType: GameType, config: unknown, state: GameState): number {
  if (gameType === "2048" && state.type === "2048") return score2048(state);
  if (gameType === "tic_tac_toe" && state.type === "tic_tac_toe") {
    return scoreTicTacToe(normalizeConfigTicTacToe(config), state);
  }
  if (gameType === "sliding_puzzle" && state.type === "sliding_puzzle") {
    return scoreSlidingPuzzle(normalizeConfigSlidingPuzzle(config), state);
  }
  if (gameType === "memory_match" && state.type === "memory_match") {
    return scoreMemoryMatch(normalizeConfigMemoryMatch(config), state);
  }
  return 0;
}

export function maxScoreFor(gameType: GameType, config: unknown): number {
  if (gameType === "2048") return maxScore2048();
  const clamped = (value: number) => Math.max(0, Math.min(MAX_SCORE_LIMIT, value));
  if (gameType === "tic_tac_toe") {
    return maxScoreTicTacToe(normalizeConfigTicTacToe(config));
  }
  if (gameType === "sliding_puzzle") {
    return maxScoreSlidingPuzzle(normalizeConfigSlidingPuzzle(config));
  }
  return clamped(maxScoreMemoryMatch(normalizeConfigMemoryMatch(config)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record);
  if (actual.length !== keys.length) return false;
  return keys.every((key) => Object.prototype.hasOwnProperty.call(record, key));
}

/** Validates one move log entry strictly (no extra keys, integer indexes). */
export function sanitizeMove(gameType: GameType, raw: unknown): GameMove | null {
  if (!isRecord(raw)) return null;
  if (gameType === "2048") {
    if (!hasExactKeys(raw, ["type", "dir"])) return null;
    if (raw.type !== "move") return null;
    if (typeof raw.dir !== "string" || !(DIRECTION_2048 as readonly string[]).includes(raw.dir)) {
      return null;
    }
    return { type: "move", dir: raw.dir as Direction2048 };
  }
  if (gameType === "tic_tac_toe") {
    if (!hasExactKeys(raw, ["type", "cell"])) return null;
    if (raw.type !== "move" || typeof raw.cell !== "number" || !Number.isInteger(raw.cell)) {
      return null;
    }
    return { type: "move", cell: raw.cell };
  }
  if (gameType === "sliding_puzzle") {
    if (!hasExactKeys(raw, ["type", "tile"])) return null;
    if (raw.type !== "move" || typeof raw.tile !== "number" || !Number.isInteger(raw.tile)) {
      return null;
    }
    return { type: "move", tile: raw.tile };
  }
  if (!hasExactKeys(raw, ["type", "card"])) return null;
  if (raw.type !== "flip" || typeof raw.card !== "number" || !Number.isInteger(raw.card)) {
    return null;
  }
  return { type: "flip", card: raw.card };
}

function serializedByteLength(value: unknown): number | null {
  try {
    const json = JSON.stringify(value);
    if (typeof json !== "string") return null;
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(json).length;
    return json.length * 2;
  } catch {
    return null;
  }
}

/**
 * Replays a move log from scratch and recomputes the score/state.
 * Rejects illegal moves, wrong game types, extra keys, oversized logs or invalid configs.
 */
export function replayGame(
  gameType: GameType,
  config: unknown,
  seed: string,
  rawMoves: unknown,
): ReplayResult {
  const validation = validateGameConfig(gameType, config);
  if (!validation.valid) {
    return {
      valid: false,
      score: 0,
      completed: false,
      movesAccepted: 0,
      maxScore: 0,
      error: "Invalid game configuration.",
    };
  }
  const maxScore = maxScoreFor(gameType, validation.config);
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128) {
    return {
      valid: false,
      score: 0,
      completed: false,
      movesAccepted: 0,
      maxScore,
      error: "Invalid session seed.",
    };
  }
  if (!Array.isArray(rawMoves)) {
    return {
      valid: false,
      score: 0,
      completed: false,
      movesAccepted: 0,
      maxScore,
      error: "Move log must be an array.",
    };
  }
  if (rawMoves.length > MAX_MOVE_LOG_ENTRIES) {
    return {
      valid: false,
      score: 0,
      completed: false,
      movesAccepted: 0,
      maxScore,
      error: "Move log is too long.",
    };
  }
  const bytes = serializedByteLength(rawMoves);
  if (bytes === null || bytes > MAX_MOVE_LOG_BYTES) {
    return {
      valid: false,
      score: 0,
      completed: false,
      movesAccepted: 0,
      maxScore,
      error: "Move log is too large.",
    };
  }

  let state = createInitialState(gameType, validation.config, seed);
  for (let index = 0; index < rawMoves.length; index += 1) {
    const move = sanitizeMove(gameType, rawMoves[index]);
    if (!move) {
      return {
        valid: false,
        score: 0,
        completed: false,
        movesAccepted: index,
        maxScore,
        error: `Invalid move format at index ${index}.`,
      };
    }
    const next = applyMove(gameType, validation.config, seed, state, move);
    if (!next) {
      return {
        valid: false,
        score: 0,
        completed: false,
        movesAccepted: index,
        maxScore,
        error: `Illegal move at index ${index}.`,
      };
    }
    state = next;
  }

  const score = scoreState(gameType, validation.config, state);
  const completed = isCompleted(gameType, state);
  if (!Number.isFinite(score) || score < 0 || score > maxScore) {
    return {
      valid: false,
      score: 0,
      completed: false,
      movesAccepted: rawMoves.length,
      maxScore,
      error: "Computed score is outside configured bounds.",
    };
  }
  return {
    valid: true,
    score,
    completed,
    movesAccepted: rawMoves.length,
    maxScore,
    state,
  };
}
