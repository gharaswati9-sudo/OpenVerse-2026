// Shared types for the deterministic, client-safe game engines.

export const ENGINE_GAME_TYPES = ["2048", "tic_tac_toe", "sliding_puzzle", "memory_match"] as const;
export type GameType = (typeof ENGINE_GAME_TYPES)[number];

export const DIRECTION_2048 = ["up", "down", "left", "right"] as const;
export type Direction2048 = (typeof DIRECTION_2048)[number];

export type Move2048 = { type: "move"; dir: Direction2048 };
export type MoveTicTacToe = { type: "move"; cell: number };
export type MoveSlidingPuzzle = { type: "move"; tile: number };
export type MoveMemoryMatch = { type: "flip"; card: number };

export type GameMove = Move2048 | MoveTicTacToe | MoveSlidingPuzzle | MoveMemoryMatch;

export interface Game2048State {
  type: "2048";
  grid: number[][];
  score: number;
  moves: number;
  over: boolean;
  won: boolean;
  /** Number of tiles spawned so far (drives deterministic RNG step). */
  spawns: number;
}

export interface TicTacToeState {
  type: "tic_tac_toe";
  board: number[];
  outcome: "win" | "loss" | "draw" | null;
  done: boolean;
  /** Number of accepted human moves so far. */
  turns: number;
}

export interface SlidingPuzzleState {
  type: "sliding_puzzle";
  /** Flattened row-major board; 0 is the blank tile. */
  grid: number[];
  moves: number;
  completed: boolean;
}

export interface MemoryMatchState {
  type: "memory_match";
  /** Shuffled deck values at each position. */
  cards: number[];
  matched: boolean[];
  /** First flipped card of the current turn, or null. */
  faceUp: number | null;
  turns: number;
  flips: number;
  matchedPairs: number;
  completed: boolean;
}

export type GameState = Game2048State | TicTacToeState | SlidingPuzzleState | MemoryMatchState;

export interface Config2048 {
  size: number;
  target: number;
  spawnFourChance: number;
}

export interface ConfigTicTacToe {
  boardSize: 3;
  opponent: "simple";
  winScore: number;
  drawScore: number;
}

export interface ConfigSlidingPuzzle {
  size: number;
  shuffleMoves: number;
  scorePerMove: number;
  baseScore: number;
  completionBonus: number;
}

export interface ConfigMemoryMatch {
  pairs: number;
  scorePerTurn: number;
  completionBonus: number;
}

export type GameConfig = Config2048 | ConfigTicTacToe | ConfigSlidingPuzzle | ConfigMemoryMatch;

export type RawGameConfig = Record<string, unknown>;

export type ConfigValidationResult =
  { valid: true; config: RawGameConfig } | { valid: false; errors: string[] };

export interface ReplayResult {
  valid: boolean;
  score: number;
  completed: boolean;
  movesAccepted: number;
  maxScore: number;
  error?: string;
  state?: GameState;
}

export const MAX_MOVE_LOG_ENTRIES = 20000;
export const MAX_MOVE_LOG_BYTES = 500_000;
export const MAX_SCORE_LIMIT = 1_000_000;
export const MAX_DAY_MS = 86_400_000;
