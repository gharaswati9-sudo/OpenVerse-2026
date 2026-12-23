import { createRng, pickIndex } from "./rng";
import {
  MAX_SCORE_LIMIT,
  type ConfigTicTacToe,
  type GameMove,
  type GameState,
  type MoveTicTacToe,
  type RawGameConfig,
  type TicTacToeState,
} from "./types";

export const DEFAULT_CONFIG_TICTACTOE: ConfigTicTacToe = {
  boardSize: 3,
  opponent: "simple",
  winScore: 100,
  drawScore: 25,
};

const LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function validateConfigTicTacToe(raw: unknown): {
  config?: ConfigTicTacToe;
  errors: string[];
} {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { errors: ["Config must be an object."] };
  }
  const record = raw as RawGameConfig;
  const errors: string[] = [];
  const allowed = new Set(["boardSize", "opponent", "winScore", "drawScore"]);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) errors.push(`Unknown config key: ${key}.`);
  }
  const boardSize = record.boardSize ?? 3;
  const opponent = record.opponent ?? "simple";
  const winScore = record.winScore ?? DEFAULT_CONFIG_TICTACTOE.winScore;
  const drawScore = record.drawScore ?? DEFAULT_CONFIG_TICTACTOE.drawScore;
  if (boardSize !== 3) errors.push("boardSize must be 3.");
  if (opponent !== "simple") errors.push("opponent must be simple.");
  if (
    typeof winScore !== "number" ||
    !Number.isInteger(winScore) ||
    winScore < 0 ||
    winScore > MAX_SCORE_LIMIT
  ) {
    errors.push(`winScore must be an integer between 0 and ${MAX_SCORE_LIMIT}.`);
  }
  if (
    typeof drawScore !== "number" ||
    !Number.isInteger(drawScore) ||
    drawScore < 0 ||
    drawScore > MAX_SCORE_LIMIT
  ) {
    errors.push(`drawScore must be an integer between 0 and ${MAX_SCORE_LIMIT}.`);
  }
  if (errors.length > 0) return { errors };
  return {
    errors: [],
    config: {
      boardSize: 3,
      opponent: "simple",
      winScore: winScore as number,
      drawScore: drawScore as number,
    },
  };
}

export function normalizeConfigTicTacToe(raw: unknown): ConfigTicTacToe {
  const result = validateConfigTicTacToe(raw);
  return result.config ?? DEFAULT_CONFIG_TICTACTOE;
}

function emptyBoard(): number[] {
  return Array.from({ length: 9 }, () => 0);
}

function winnerOf(board: number[]): number {
  for (const [a, b, c] of LINES) {
    if (board[a] !== 0 && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return 0;
}

function winningCells(board: number[], mark: number): number[] {
  const cells: number[] = [];
  for (let cell = 0; cell < 9; cell += 1) {
    if (board[cell] !== 0) continue;
    board[cell] = mark;
    if (winnerOf(board) === mark) cells.push(cell);
    board[cell] = 0;
  }
  return cells;
}

/** Deterministic "simple" opponent: win, block, center, corners, then edges. */
function chooseAiCell(board: number[], seed: string, turn: number): number {
  const rng = createRng(`${seed}:ttt:${turn}`);
  const winNow = winningCells(board, 2);
  if (winNow.length > 0) return winNow[pickIndex(rng, winNow.length)];
  const block = winningCells(board, 1);
  if (block.length > 0) return block[pickIndex(rng, block.length)];
  if (board[4] === 0) return 4;
  const corners = [0, 2, 6, 8].filter((cell) => board[cell] === 0);
  if (corners.length > 0) return corners[pickIndex(rng, corners.length)];
  const edges = [1, 3, 5, 7].filter((cell) => board[cell] === 0);
  if (edges.length > 0) return edges[pickIndex(rng, edges.length)];
  const free = board.map((value, index) => (value === 0 ? index : -1)).filter((i) => i >= 0);
  return free.length > 0 ? free[0] : -1;
}

export function createInitialStateTicTacToe(): TicTacToeState {
  return {
    type: "tic_tac_toe",
    board: emptyBoard(),
    outcome: null,
    done: false,
    turns: 0,
  };
}

export function isCompletedTicTacToe(state: TicTacToeState): boolean {
  return state.done;
}

export function scoreTicTacToe(config: ConfigTicTacToe, state: TicTacToeState): number {
  if (!state.done) return 0;
  if (state.outcome === "win") return config.winScore;
  if (state.outcome === "draw") return config.drawScore;
  return 0;
}

export function maxScoreTicTacToe(config: ConfigTicTacToe): number {
  return Math.min(MAX_SCORE_LIMIT, Math.max(config.winScore, config.drawScore));
}

export function applyMoveTicTacToe(
  config: ConfigTicTacToe,
  seed: string,
  state: TicTacToeState,
  move: GameMove,
): TicTacToeState | null {
  if (move.type !== "move") return null;
  const cell = (move as MoveTicTacToe).cell;
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) return null;
  if (state.done) return null;
  if (state.board[cell] !== 0) return null;
  const board = [...state.board];
  board[cell] = 1;
  const turns = state.turns + 1;
  const check = (): "win" | "loss" | "draw" | null => {
    const winner = winnerOf(board);
    if (winner === 1) return "win";
    if (winner === 2) return "loss";
    if (board.every((value) => value !== 0)) return "draw";
    return null;
  };
  let outcome = check();
  if (!outcome) {
    const aiCell = chooseAiCell(board, seed, turns);
    if (aiCell < 0) {
      outcome = "draw";
    } else {
      board[aiCell] = 2;
      outcome = check();
    }
  }
  return {
    type: "tic_tac_toe",
    board,
    outcome,
    done: outcome !== null,
    turns,
  };
}

export function stateTicTacToe(value: GameState): TicTacToeState {
  if (value.type !== "tic_tac_toe") throw new Error("Expected tic tac toe state");
  return value;
}

// Keep config referenced for parity with other engines.
export type { ConfigTicTacToe };
