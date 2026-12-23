import { createRng } from "./rng";
import {
  MAX_SCORE_LIMIT,
  type Config2048,
  type Game2048State,
  type GameMove,
  type GameState,
  type Move2048,
  type RawGameConfig,
} from "./types";

export const DEFAULT_CONFIG_2048: Config2048 = {
  size: 4,
  target: 2048,
  spawnFourChance: 0.1,
};

export function validateConfig2048(raw: unknown): { config?: Config2048; errors: string[] } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { errors: ["Config must be an object."] };
  }
  const record = raw as RawGameConfig;
  const errors: string[] = [];
  const allowed = new Set(["size", "target", "spawnFourChance"]);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) errors.push(`Unknown config key: ${key}.`);
  }
  const size = record.size ?? DEFAULT_CONFIG_2048.size;
  const target = record.target ?? DEFAULT_CONFIG_2048.target;
  const spawnFourChance = record.spawnFourChance ?? DEFAULT_CONFIG_2048.spawnFourChance;
  if (typeof size !== "number" || !Number.isInteger(size) || size < 2 || size > 8) {
    errors.push("size must be an integer between 2 and 8.");
  }
  if (
    typeof target !== "number" ||
    !Number.isInteger(target) ||
    target < 16 ||
    target > 131072 ||
    (target & (target - 1)) !== 0
  ) {
    errors.push("target must be a power of two between 16 and 131072.");
  }
  if (
    typeof spawnFourChance !== "number" ||
    !Number.isFinite(spawnFourChance) ||
    spawnFourChance < 0 ||
    spawnFourChance > 1
  ) {
    errors.push("spawnFourChance must be between 0 and 1.");
  }
  if (errors.length > 0) return { errors };
  return {
    errors: [],
    config: {
      size: size as number,
      target: target as number,
      spawnFourChance: spawnFourChance as number,
    },
  };
}

export function normalizeConfig2048(raw: unknown): Config2048 {
  const result = validateConfig2048(raw);
  return result.config ?? DEFAULT_CONFIG_2048;
}

function emptyGrid(size: number): number[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
}

function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => [...row]);
}

function spawnTile(grid: number[][], seed: string, spawns: number, spawnFourChance: number) {
  const empty: Array<{ row: number; col: number }> = [];
  for (let r = 0; r < grid.length; r += 1) {
    for (let c = 0; c < grid[r].length; c += 1) {
      if (grid[r][c] === 0) empty.push({ row: r, col: c });
    }
  }
  if (empty.length === 0) return false;
  const rng = createRng(`${seed}:spawn:${spawns}`);
  const spot = empty[Math.min(empty.length - 1, Math.floor(rng() * empty.length))];
  const value = rng() < spawnFourChance ? 4 : 2;
  grid[spot.row][spot.col] = value;
  return true;
}

function slideLine(line: number[]): { line: number[]; gained: number; moved: boolean } {
  const compact = line.filter((value) => value !== 0);
  const merged: number[] = [];
  let gained = 0;
  let index = 0;
  while (index < compact.length) {
    const current = compact[index];
    if (index + 1 < compact.length && compact[index + 1] === current) {
      const value = current * 2;
      merged.push(value);
      gained += value;
      index += 2;
    } else {
      merged.push(current);
      index += 1;
    }
  }
  while (merged.length < line.length) merged.push(0);
  const moved = line.some((value, idx) => value !== merged[idx]);
  return { line: merged, gained, moved };
}

function hasMoves(grid: number[][]): boolean {
  const size = grid.length;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const value = grid[r][c];
      if (value === 0) return true;
      if (r + 1 < size && grid[r + 1][c] === value) return true;
      if (c + 1 < size && grid[r][c + 1] === value) return true;
    }
  }
  return false;
}

export function createInitialState2048(config: Config2048, seed: string): Game2048State {
  const grid = emptyGrid(config.size);
  let spawns = 0;
  if (spawnTile(grid, seed, spawns, config.spawnFourChance)) spawns += 1;
  if (spawnTile(grid, seed, spawns, config.spawnFourChance)) spawns += 1;
  return {
    type: "2048",
    grid,
    score: 0,
    moves: 0,
    over: false,
    won: false,
    spawns,
  };
}

export function isCompleted2048(state: Game2048State): boolean {
  return state.won || state.over;
}

export function score2048(state: Game2048State): number {
  return state.score;
}

export function maxScore2048(): number {
  return MAX_SCORE_LIMIT;
}

export function applyMove2048(
  config: Config2048,
  seed: string,
  state: Game2048State,
  move: GameMove,
): Game2048State | null {
  if (move.type !== "move") return null;
  const dir = (move as Move2048).dir;
  if (state.over || state.won) return null;
  const size = config.size;
  const grid = cloneGrid(state.grid);
  let gained = 0;
  let moved = false;

  if (dir === "left" || dir === "right") {
    for (let r = 0; r < size; r += 1) {
      const line = grid[r];
      const input = dir === "left" ? line : [...line].reverse();
      const result = slideLine(input);
      const output = dir === "left" ? result.line : [...result.line].reverse();
      grid[r] = output;
      gained += result.gained;
      if (result.moved) moved = true;
    }
  } else if (dir === "up" || dir === "down") {
    for (let c = 0; c < size; c += 1) {
      const line = Array.from({ length: size }, (_, r) => grid[r][c]);
      const input = dir === "up" ? line : [...line].reverse();
      const result = slideLine(input);
      const output = dir === "up" ? result.line : [...result.line].reverse();
      for (let r = 0; r < size; r += 1) grid[r][c] = output[r];
      gained += result.gained;
      if (result.moved) moved = true;
    }
  } else {
    return null;
  }

  if (!moved) return null;

  let spawns = state.spawns;
  if (spawnTile(grid, seed, spawns, config.spawnFourChance)) spawns += 1;
  const won = grid.some((row) => row.some((value) => value >= config.target));
  const over = !hasMoves(grid);
  return {
    type: "2048",
    grid,
    score: state.score + gained,
    moves: state.moves + 1,
    over,
    won,
    spawns,
  };
}

export function state2048(value: GameState): Game2048State {
  if (value.type !== "2048") throw new Error("Expected 2048 state");
  return value;
}
