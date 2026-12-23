"use client";

import type { CSSProperties } from "react";
import type {
  Direction2048,
  Game2048State,
  MemoryMatchState,
  SlidingPuzzleState,
  TicTacToeState,
} from "@/modules/games/engines";

function gridStyle(size: number): CSSProperties {
  return { "--game-grid-size": size } as CSSProperties;
}

const DIRECTION_BUTTONS: Array<{ dir: Direction2048; label: string; aria: string }> = [
  { dir: "up", label: "↑", aria: "Move up" },
  { dir: "left", label: "←", aria: "Move left" },
  { dir: "down", label: "↓", aria: "Move down" },
  { dir: "right", label: "→", aria: "Move right" },
];

export function Board2048({
  state,
  onMove,
  disabled,
}: {
  state: Game2048State;
  onMove: (dir: Direction2048) => void;
  disabled: boolean;
}) {
  return (
    <div className="game-2048-wrap">
      <div
        className="game-2048-board"
        style={gridStyle(state.grid.length)}
        role="img"
        aria-label={`2048 board, current score ${state.score}`}
      >
        {state.grid.flatMap((row, rowIndex) =>
          row.map((value, colIndex) => (
            <div
              key={`${rowIndex}-${colIndex}`}
              className={`game-2048-cell${value === 0 ? " is-empty" : ""} g2048-v${
                value === 0 ? 0 : Math.min(13, Math.max(1, Math.round(Math.log2(value))))
              }`}
            >
              {value > 0 ? value : ""}
            </div>
          )),
        )}
      </div>
      <div className="game-2048-controls" aria-label="Movement controls">
        {DIRECTION_BUTTONS.map((item) => (
          <button
            key={item.dir}
            type="button"
            className="game-control-btn"
            onClick={() => onMove(item.dir)}
            disabled={disabled}
            aria-label={item.aria}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="field-hint game-board-hint">
        Use the arrow buttons, your keyboard arrows, or swipe on mobile. Merge equal tiles to reach{" "}
        the target.
      </p>
    </div>
  );
}

export function BoardTicTacToe({
  state,
  onCell,
  disabled,
}: {
  state: TicTacToeState;
  onCell: (cell: number) => void;
  disabled: boolean;
}) {
  return (
    <div className="game-ttt-wrap">
      <div className="game-ttt-board" role="grid" aria-label="Tic-tac-toe board">
        {state.board.map((value, index) => (
          <button
            key={index}
            type="button"
            role="gridcell"
            className={`game-ttt-cell${value === 1 ? " is-x" : value === 2 ? " is-o" : ""}`}
            onClick={() => onCell(index)}
            disabled={disabled || state.done || value !== 0}
            aria-label={
              value === 1
                ? `Cell ${index + 1}: you`
                : value === 2
                  ? `Cell ${index + 1}: opponent`
                  : `Play cell ${index + 1}`
            }
          >
            {value === 1 ? "X" : value === 2 ? "O" : ""}
          </button>
        ))}
      </div>
      <p className="field-hint game-board-hint">You are X. The opponent answers after each move.</p>
    </div>
  );
}

export function BoardSlidingPuzzle({
  state,
  size,
  onMove,
  disabled,
}: {
  state: SlidingPuzzleState;
  size: number;
  onMove: (tile: number) => void;
  disabled: boolean;
}) {
  const blankIndex = state.grid.indexOf(0);
  return (
    <div className="game-sliding-wrap">
      <div
        className="game-sliding-board"
        style={gridStyle(size)}
        role="group"
        aria-label="Sliding puzzle board"
      >
        {state.grid.map((tile, index) => {
          if (tile === 0) {
            return <span key="blank" className="game-sliding-tile is-blank" aria-hidden="true" />;
          }
          const row = Math.floor(index / size);
          const col = index % size;
          const blankRow = Math.floor(blankIndex / size);
          const blankCol = blankIndex % size;
          const adjacent = Math.abs(row - blankRow) + Math.abs(col - blankCol) === 1;
          return (
            <button
              key={tile}
              type="button"
              className={`game-sliding-tile${adjacent ? " can-move" : ""}`}
              onClick={() => onMove(tile)}
              disabled={disabled || state.completed || !adjacent}
              aria-label={`Slide tile ${tile}`}
            >
              {tile}
            </button>
          );
        })}
      </div>
      <p className="field-hint game-board-hint">
        Click a tile beside the blank space to slide it. Solve the puzzle in as few moves as
        possible.
      </p>
    </div>
  );
}

export function BoardMemoryMatch({
  state,
  onFlip,
  disabled,
  revealed,
}: {
  state: MemoryMatchState;
  onFlip: (card: number) => void;
  disabled: boolean;
  revealed: number[];
}) {
  const columns = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(state.cards.length))));
  return (
    <div className="game-memory-wrap">
      <div
        className="game-memory-board"
        style={gridStyle(columns)}
        role="group"
        aria-label="Memory match board"
      >
        {state.cards.map((value, index) => {
          const matched = state.matched[index];
          const visible = matched || state.faceUp === index || revealed.includes(index);
          return (
            <button
              key={index}
              type="button"
              className={`game-memory-card${visible ? " is-visible" : ""}${matched ? " is-matched" : ""}`}
              onClick={() => onFlip(index)}
              disabled={disabled || matched || state.completed || state.faceUp === index}
              aria-label={visible ? `Card ${index + 1}: ${value}` : `Flip card ${index + 1}`}
              aria-pressed={visible}
            >
              {visible ? value : "?"}
            </button>
          );
        })}
      </div>
      <p className="field-hint game-board-hint">
        Flip two cards per turn. Matched pairs stay face up.
      </p>
    </div>
  );
}
