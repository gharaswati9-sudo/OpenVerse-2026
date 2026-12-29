"use client";
import { useEffect, useRef, type TouchEvent } from "react";
import type { GameState, GameMove, Direction2048 } from "@/modules/games/engines";
import {
  Board2048,
  BoardMemoryMatch,
  BoardSlidingPuzzle,
  BoardTicTacToe,
} from "@/components/games/GameBoards";

export function PlayableBoard({
  state,
  config,
  canInteract,
  flashCards,
  applyUserMove,
}: {
  state: GameState;
  config: Record<string, unknown>;
  canInteract: boolean;
  flashCards: number[];
  applyUserMove: (move: GameMove) => void;
}) {
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const memoryDisabled = !canInteract || flashCards.length > 0;
  useEffect(() => {
    if (state.type !== "2048" || !canInteract) return;
    const keyMap: Record<string, Direction2048> = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
    };
    function onKeyDown(event: KeyboardEvent) {
      const dir = keyMap[event.key];
      if (!dir) return;
      event.preventDefault();
      applyUserMove({ type: "move", dir });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, canInteract, applyUserMove]);

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (state.type !== "2048" || !canInteract) return;
    const touch = event.touches[0];
    if (!touch) return;
    touchStart.current = { x: touch.clientX, y: touch.clientY };
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (state.type !== "2048" || !canInteract) return;
    const start = touchStart.current;
    touchStart.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    const dir: Direction2048 =
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    applyUserMove({ type: "move", dir });
  }

  return (
    <div className="game-board-area" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {state.type === "2048" ? (
        <Board2048
          state={state}
          disabled={!canInteract}
          onMove={(dir) => applyUserMove({ type: "move", dir })}
        />
      ) : state.type === "tic_tac_toe" ? (
        <BoardTicTacToe
          state={state}
          disabled={!canInteract}
          onCell={(cell) => applyUserMove({ type: "move", cell })}
        />
      ) : state.type === "sliding_puzzle" ? (
        <BoardSlidingPuzzle
          state={state}
          size={typeof config.size === "number" ? config.size : 3}
          disabled={!canInteract}
          onMove={(tile) => applyUserMove({ type: "move", tile })}
        />
      ) : (
        <BoardMemoryMatch
          state={state}
          disabled={memoryDisabled}
          revealed={flashCards}
          onFlip={(card) => applyUserMove({ type: "flip", card })}
        />
      )}
    </div>
  );
}
