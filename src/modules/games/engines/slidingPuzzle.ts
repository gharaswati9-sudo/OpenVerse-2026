import { createRng } from "./rng";
import {
  MAX_SCORE_LIMIT,
  type ConfigSlidingPuzzle,
  type GameMove,
  type GameState,
  type MoveSlidingPuzzle,
  type RawGameConfig,
  type SlidingPuzzleState,
} from "./types";

/** Score = completed ? max(0, baseScore + completionBonus - moves * scorePerMove) : 0. */
export function defaultBaseScore(size: number): number {
  return size * size * 100;
}

export const DEFAULT_COMPLETION_BONUS = 300;

export function defaultConfigSlidingPuzzle(size = 3, shuffleMoves = 40): ConfigSlidingPuzzle {
  return {
    size,
    shuffleMoves,
    scorePerMove: 10,
    baseScore: defaultBaseScore(size),
    completionBonus: DEFAULT_COMPLETION_BONUS,
  };
}

export function validateConfigSlidingPuzzle(raw: unknown): {
  config?: ConfigSlidingPuzzle;
  errors: string[];
} {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { errors: ["Config must be an object."] };
  }
  const record = raw as RawGameConfig;
  const errors: string[] = [];
  const allowed = new Set(["size", "shuffleMoves", "scorePerMove", "baseScore", "completionBonus"]);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) errors.push(`Unknown config key: ${key}.`);
  }
  const size = record.size ?? 3;
  const shuffleMoves = record.shuffleMoves ?? 40;
  const scorePerMove = record.scorePerMove ?? 10;
  if (typeof size !== "number" || !Number.isInteger(size) || size < 2 || size > 5) {
    errors.push("size must be an integer between 2 and 5.");
  }
  if (
    typeof shuffleMoves !== "number" ||
    !Number.isInteger(shuffleMoves) ||
    shuffleMoves < 1 ||
    shuffleMoves > 500
  ) {
    errors.push("shuffleMoves must be an integer between 1 and 500.");
  }
  if (
    typeof scorePerMove !== "number" ||
    !Number.isInteger(scorePerMove) ||
    scorePerMove < 0 ||
    scorePerMove > 1000
  ) {
    errors.push("scorePerMove must be an integer between 0 and 1000.");
  }
  const resolvedSize = typeof size === "number" && Number.isInteger(size) ? size : 3;
  const baseScore = record.baseScore ?? defaultBaseScore(resolvedSize);
  const completionBonus = record.completionBonus ?? DEFAULT_COMPLETION_BONUS;
  if (
    typeof baseScore !== "number" ||
    !Number.isInteger(baseScore) ||
    baseScore < 0 ||
    baseScore > MAX_SCORE_LIMIT
  ) {
    errors.push(`baseScore must be an integer between 0 and ${MAX_SCORE_LIMIT}.`);
  }
  if (
    typeof completionBonus !== "number" ||
    !Number.isInteger(completionBonus) ||
    completionBonus < 0 ||
    completionBonus > MAX_SCORE_LIMIT
  ) {
    errors.push(`completionBonus must be an integer between 0 and ${MAX_SCORE_LIMIT}.`);
  }
  if (typeof baseScore === "number" && typeof completionBonus === "number") {
    if (baseScore + completionBonus > MAX_SCORE_LIMIT) {
      errors.push(`baseScore + completionBonus must be at most ${MAX_SCORE_LIMIT}.`);
    }
  }
  if (errors.length > 0) return { errors };
  return {
    errors: [],
    config: {
      size: size as number,
      shuffleMoves: shuffleMoves as number,
      scorePerMove: scorePerMove as number,
      baseScore: baseScore as number,
      completionBonus: completionBonus as number,
    },
  };
}

export function normalizeConfigSlidingPuzzle(raw: unknown): ConfigSlidingPuzzle {
  const result = validateConfigSlidingPuzzle(raw);
  return result.config ?? defaultConfigSlidingPuzzle();
}

function solvedGrid(size: number): number[] {
  const total = size * size;
  return Array.from({ length: total }, (_, index) => (index === total - 1 ? 0 : index + 1));
}

function neighborsOf(index: number, size: number): number[] {
  const row = Math.floor(index / size);
  const col = index % size;
  const result: number[] = [];
  if (row > 0) result.push(index - size);
  if (row < size - 1) result.push(index + size);
  if (col > 0) result.push(index - 1);
  if (col < size - 1) result.push(index + 1);
  return result;
}

function isSolved(grid: number[], size: number): boolean {
  const target = solvedGrid(size);
  return grid.every((value, index) => value === target[index]);
}

export function createInitialStateSlidingPuzzle(
  config: ConfigSlidingPuzzle,
  seed: string,
): SlidingPuzzleState {
  const size = config.size;
  const grid = solvedGrid(size);
  const rng = createRng(`${seed}:sliding:shuffle`);
  let blank = grid.length - 1;
  let previous = -1;
  for (let step = 0; step < config.shuffleMoves; step += 1) {
    const candidates = neighborsOf(blank, size).filter((cell) => cell !== previous);
    const pool = candidates.length > 0 ? candidates : neighborsOf(blank, size);
    const pick = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    grid[blank] = grid[pick];
    grid[pick] = 0;
    previous = blank;
    blank = pick;
  }
  if (isSolved(grid, size)) {
    const target = neighborsOf(blank, size)[0];
    grid[blank] = grid[target];
    grid[target] = 0;
  }
  return {
    type: "sliding_puzzle",
    grid,
    moves: 0,
    completed: false,
  };
}

export function isCompletedSlidingPuzzle(state: SlidingPuzzleState): boolean {
  return state.completed;
}

export function scoreSlidingPuzzle(config: ConfigSlidingPuzzle, state: SlidingPuzzleState): number {
  if (!state.completed) return 0;
  return Math.max(0, config.baseScore + config.completionBonus - state.moves * config.scorePerMove);
}

export function maxScoreSlidingPuzzle(config: ConfigSlidingPuzzle): number {
  return Math.min(MAX_SCORE_LIMIT, config.baseScore + config.completionBonus);
}

export function applyMoveSlidingPuzzle(
  config: ConfigSlidingPuzzle,
  state: SlidingPuzzleState,
  move: GameMove,
): SlidingPuzzleState | null {
  if (move.type !== "move") return null;
  const tile = (move as MoveSlidingPuzzle).tile;
  if (!Number.isInteger(tile) || tile <= 0) return null;
  if (state.completed) return null;
  const size = config.size;
  const tileIndex = state.grid.indexOf(tile);
  const blankIndex = state.grid.indexOf(0);
  if (tileIndex < 0 || blankIndex < 0) return null;
  const adjacent = neighborsOf(blankIndex, size).includes(tileIndex);
  if (!adjacent) return null;
  const grid = [...state.grid];
  grid[blankIndex] = tile;
  grid[tileIndex] = 0;
  const completed = isSolved(grid, size);
  return {
    type: "sliding_puzzle",
    grid,
    moves: state.moves + 1,
    completed,
  };
}

export function stateSlidingPuzzle(value: GameState): SlidingPuzzleState {
  if (value.type !== "sliding_puzzle") throw new Error("Expected sliding puzzle state");
  return value;
}

export type { ConfigSlidingPuzzle };
