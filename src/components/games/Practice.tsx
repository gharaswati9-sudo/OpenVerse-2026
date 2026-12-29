"use client";
import { useState, useEffect } from "react";
import {
  applyMove,
  createInitialState,
  isCompleted,
  scoreState,
  type GameMove,
} from "@/modules/games/engines";
import type { GameSummary } from "@/modules/games/types";
import { PlayableBoard } from "./PlayableBoard";

export function Practice({ game, seed }: { game: GameSummary; seed: string }) {
  const { gameType: type, config } = game;
  const [round, setRound] = useState(seed);
  const [state, setState] = useState(() => createInitialState(type, config, seed));
  const [flash, setFlash] = useState<number[]>([]);
  const [best, setBest] = useState(0);
  useEffect(() => {
    if (!flash.length) return;
    const timer = setTimeout(() => setFlash([]), 650);
    return () => clearTimeout(timer);
  }, [flash]);
  const done = isCompleted(type, state);
  function move(input: GameMove) {
    if (done || flash.length) return;
    const next = applyMove(type, config, round, state, input);
    if (!next) return;
    if (
      state.type === "memory_match" &&
      input.type === "flip" &&
      state.faceUp !== null &&
      state.cards[state.faceUp] !== state.cards[input.card]
    )
      setFlash([state.faceUp, input.card]);
    setState(next);
    if (isCompleted(type, next))
      setBest((previous) => Math.max(previous, scoreState(type, config, next)));
  }
  function reset() {
    const next = crypto.randomUUID();
    setRound(next);
    setState(createInitialState(type, config, next));
    setFlash([]);
  }
  return (
    <section className="game-player-panel">
      <div className="section-head">
        <h2>Solo practice</h2>
        <button className="btn btn-default" onClick={reset}>
          {done ? "Play again" : "Restart"}
        </button>
      </div>
      <p className="muted">
        Unlimited rounds. Practice scores stay here and do not enter the leaderboard.
      </p>
      <div className="row" role="status">
        <strong>
          {done ? "Final score" : "Score"} {scoreState(type, config, state)}
        </strong>
        <span>Session best {best}</span>
        {state.type === "memory_match" && (
          <span>
            {state.matchedPairs} pairs in {state.turns} turns
          </span>
        )}
        {state.type === "sliding_puzzle" && <span>{state.moves} moves</span>}
        {state.type === "tic_tac_toe" && (
          <span>
            {done
              ? state.outcome === "win"
                ? "You won!"
                : state.outcome === "draw"
                  ? "Draw"
                  : "Sparky won"
              : "Your turn (X)"}
          </span>
        )}
      </div>
      <PlayableBoard
        state={state}
        config={config}
        canInteract={!done}
        flashCards={flash}
        applyUserMove={move}
      />
    </section>
  );
}
