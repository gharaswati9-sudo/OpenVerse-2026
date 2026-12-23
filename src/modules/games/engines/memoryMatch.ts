import { createRng, shuffleWithRng } from "./rng";
import {
  MAX_SCORE_LIMIT,
  type ConfigMemoryMatch,
  type GameMove,
  type GameState,
  type MemoryMatchState,
  type MoveMemoryMatch,
  type RawGameConfig,
} from "./types";

export const DEFAULT_CONFIG_MEMORY: ConfigMemoryMatch = {
  pairs: 6,
  scorePerTurn: 15,
  completionBonus: 200,
};

/**
 * Score = completed
 *   ? max(0, pairs * 100 + completionBonus - max(0, turns - pairs) * scorePerTurn)
 *   : 0
 * Each completed turn is two flips. Fewer turns than `pairs` is impossible.
 */
export function validateConfigMemoryMatch(raw: unknown): {
  config?: ConfigMemoryMatch;
  errors: string[];
} {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { errors: ["Config must be an object."] };
  }
  const record = raw as RawGameConfig;
  const errors: string[] = [];
  const allowed = new Set(["pairs", "scorePerTurn", "completionBonus"]);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) errors.push(`Unknown config key: ${key}.`);
  }
  const pairs = record.pairs ?? DEFAULT_CONFIG_MEMORY.pairs;
  const scorePerTurn = record.scorePerTurn ?? DEFAULT_CONFIG_MEMORY.scorePerTurn;
  const completionBonus = record.completionBonus ?? DEFAULT_CONFIG_MEMORY.completionBonus;
  if (typeof pairs !== "number" || !Number.isInteger(pairs) || pairs < 2 || pairs > 12) {
    errors.push("pairs must be an integer between 2 and 12.");
  }
  if (
    typeof scorePerTurn !== "number" ||
    !Number.isInteger(scorePerTurn) ||
    scorePerTurn < 0 ||
    scorePerTurn > 1000
  ) {
    errors.push("scorePerTurn must be an integer between 0 and 1000.");
  }
  if (
    typeof completionBonus !== "number" ||
    !Number.isInteger(completionBonus) ||
    completionBonus < 0 ||
    completionBonus > MAX_SCORE_LIMIT
  ) {
    errors.push(`completionBonus must be an integer between 0 and ${MAX_SCORE_LIMIT}.`);
  }
  if (typeof pairs === "number" && pairs * 100 + Number(completionBonus) > MAX_SCORE_LIMIT) {
    errors.push(`Max score must be at most ${MAX_SCORE_LIMIT}.`);
  }
  if (errors.length > 0) return { errors };
  return {
    errors: [],
    config: {
      pairs: pairs as number,
      scorePerTurn: scorePerTurn as number,
      completionBonus: completionBonus as number,
    },
  };
}

export function normalizeConfigMemoryMatch(raw: unknown): ConfigMemoryMatch {
  const result = validateConfigMemoryMatch(raw);
  return result.config ?? DEFAULT_CONFIG_MEMORY;
}

export function createInitialStateMemoryMatch(
  config: ConfigMemoryMatch,
  seed: string,
): MemoryMatchState {
  const deck: number[] = [];
  for (let pair = 1; pair <= config.pairs; pair += 1) {
    deck.push(pair, pair);
  }
  const rng = createRng(`${seed}:memory:deck`);
  const cards = shuffleWithRng(deck, rng);
  return {
    type: "memory_match",
    cards,
    matched: cards.map(() => false),
    faceUp: null,
    turns: 0,
    flips: 0,
    matchedPairs: 0,
    completed: false,
  };
}

export function isCompletedMemoryMatch(state: MemoryMatchState): boolean {
  return state.completed;
}

export function scoreMemoryMatch(config: ConfigMemoryMatch, state: MemoryMatchState): number {
  if (!state.completed) return 0;
  const extraTurns = Math.max(0, state.turns - config.pairs);
  return Math.max(
    0,
    config.pairs * 100 + config.completionBonus - extraTurns * config.scorePerTurn,
  );
}

export function maxScoreMemoryMatch(config: ConfigMemoryMatch): number {
  return Math.min(MAX_SCORE_LIMIT, config.pairs * 100 + config.completionBonus);
}

export function applyMoveMemoryMatch(
  config: ConfigMemoryMatch,
  state: MemoryMatchState,
  move: GameMove,
): MemoryMatchState | null {
  if (move.type !== "flip") return null;
  const card = (move as MoveMemoryMatch).card;
  if (!Number.isInteger(card) || card < 0 || card >= state.cards.length) return null;
  if (state.completed) return null;
  if (state.matched[card]) return null;
  if (state.faceUp === card) return null;

  if (state.faceUp === null) {
    return {
      ...state,
      faceUp: card,
      flips: state.flips + 1,
    };
  }

  const first = state.faceUp;
  if (state.cards[first] === state.cards[card]) {
    const matched = [...state.matched];
    matched[first] = true;
    matched[card] = true;
    const matchedPairs = state.matchedPairs + 1;
    return {
      ...state,
      matched,
      faceUp: null,
      turns: state.turns + 1,
      flips: state.flips + 1,
      matchedPairs,
      completed: matchedPairs >= config.pairs,
    };
  }

  // Mismatch immediately flips both back in deterministic engine state.
  // The client can briefly show the second card before clearing the highlight.
  return {
    ...state,
    faceUp: null,
    turns: state.turns + 1,
    flips: state.flips + 1,
  };
}

export function stateMemoryMatch(value: GameState): MemoryMatchState {
  if (value.type !== "memory_match") throw new Error("Expected memory match state");
  return value;
}

export type { ConfigMemoryMatch };
