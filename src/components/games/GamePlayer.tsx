"use client";

import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/states/LoadingState";
import { ErrorState } from "@/components/states/ErrorState";
import { LocalDateTime } from "@/components/quests/LocalDateTime";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/client-api";
import {
  MAX_MOVE_LOG_ENTRIES,
  applyMove,
  createInitialState,
  isCompleted,
  sanitizeMove,
  scoreState,
  type Direction2048,
  type GameMove,
  type GameState,
  type GameType,
} from "@/modules/games/engines";
import type {
  CreatedGameSession,
  GameEventDetail,
  ResumeSessionView,
  SubmitScoreResult,
} from "@/modules/games/types";
import {
  Board2048,
  BoardMemoryMatch,
  BoardSlidingPuzzle,
  BoardTicTacToe,
} from "@/components/games/GameBoards";

interface ActiveSession {
  id: string;
  token: string;
  seed: string;
  gameType: GameType;
  config: Record<string, unknown>;
  attemptNumber: number;
  startedAt: string;
  expiresAt: string;
  submissionOpensAt: string;
  submissionClosesAt: string;
}

interface StoredAttempt {
  sessionId: string;
  token: string;
  moves: unknown[];
}

type Phase = "boot" | "idle" | "playing" | "submitted" | "error";

const FATAL_SUBMIT_CODES = new Set([
  "SCORE_INVALID",
  "SESSION_FLAGGED",
  "SESSION_EXPIRED",
  "SESSION_CLOSED",
  "INVALID_SESSION_TOKEN",
  "EVENT_CLOSED",
  "EVENT_CANCELLED",
  "ALREADY_SUBMITTED",
  "NOT_FOUND",
]);

const PLAY_BLOCKED_LABELS: Record<string, string> = {
  EVENT_CANCELLED: "This event was cancelled.",
  EVENT_NOT_OPEN: "This event is not open for play.",
  GAME_INACTIVE: "This game is not currently active.",
  SUBMISSION_CLOSED: "Submissions for this event have closed.",
  EVENT_NOT_STARTED: "This event has not started yet.",
  EVENT_ENDED: "This event has ended.",
  NOT_ZONE_MEMBER: "Join this Zone to play its events.",
  AGE_REQUIRED: "Confirm you are 18 or older in Settings before playing.",
  ATTEMPT_LIMIT_REACHED: "You have used all your attempts for this event.",
  GAME_CONFIG_INVALID: "This game's configuration is invalid.",
  ONBOARDING_REQUIRED: "Finish onboarding before playing.",
};

function storageKey(eventId: string): string {
  return `zonbify:game-attempt:${eventId}`;
}

function loadStored(eventId: string): StoredAttempt | null {
  try {
    const raw = window.localStorage.getItem(storageKey(eventId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.sessionId !== "string" ||
      typeof record.token !== "string" ||
      !Array.isArray(record.moves)
    ) {
      return null;
    }
    return { sessionId: record.sessionId, token: record.token, moves: record.moves };
  } catch {
    return null;
  }
}

function saveStored(eventId: string, attempt: StoredAttempt): void {
  try {
    window.localStorage.setItem(storageKey(eventId), JSON.stringify(attempt));
  } catch {
    // Storage may be unavailable; the server session still works.
  }
}

function clearStored(eventId: string): void {
  try {
    window.localStorage.removeItem(storageKey(eventId));
  } catch {
    // ignore
  }
}

function sessionFromCreated(created: CreatedGameSession): ActiveSession {
  return {
    id: created.id,
    token: created.token,
    seed: created.seed,
    gameType: created.gameType,
    config: created.config,
    attemptNumber: created.attemptNumber,
    startedAt: created.startedAt,
    expiresAt: created.expiresAt,
    submissionOpensAt: created.submissionOpensAt,
    submissionClosesAt: created.submissionClosesAt,
  };
}

function sessionFromResume(resumed: ResumeSessionView, token: string): ActiveSession {
  return {
    id: resumed.id,
    token,
    seed: resumed.seed,
    gameType: resumed.gameType,
    config: resumed.config,
    attemptNumber: resumed.attemptNumber,
    startedAt: resumed.startedAt,
    expiresAt: resumed.expiresAt,
    submissionOpensAt: resumed.submissionOpensAt,
    submissionClosesAt: resumed.submissionClosesAt,
  };
}

function rebuildGame(
  gameType: GameType,
  config: Record<string, unknown>,
  seed: string,
  rawMoves: unknown[],
): { state: GameState; moves: GameMove[] } {
  let state = createInitialState(gameType, config, seed);
  const moves: GameMove[] = [];
  for (const raw of rawMoves) {
    if (moves.length >= MAX_MOVE_LOG_ENTRIES) break;
    const move = sanitizeMove(gameType, raw);
    if (!move) break;
    const next = applyMove(gameType, config, seed, state, move);
    if (!next) break;
    state = next;
    moves.push(move);
  }
  return { state, moves };
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "00:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const padded = (value: number) => String(value).padStart(2, "0");
  return hours > 0
    ? `${hours}:${padded(minutes)}:${padded(seconds)}`
    : `${padded(minutes)}:${padded(seconds)}`;
}

function moveCountFor(state: GameState): number {
  if (state.type === "2048" || state.type === "sliding_puzzle") return state.moves;
  if (state.type === "tic_tac_toe") return state.turns;
  return state.flips;
}

function moveLabelFor(state: GameState): string {
  if (state.type === "2048" || state.type === "sliding_puzzle") return "Moves";
  if (state.type === "tic_tac_toe") return "Turns";
  return "Flips";
}

function completionText(state: GameState): string {
  if (state.type === "2048") {
    return state.won ? "You reached the target tile!" : "No moves left — run complete.";
  }
  if (state.type === "tic_tac_toe") {
    if (state.outcome === "win") return "You won the match!";
    if (state.outcome === "draw") return "It's a draw.";
    return "The opponent won this round.";
  }
  if (state.type === "sliding_puzzle") return "Puzzle solved!";
  return "All pairs matched!";
}

export function GamePlayer({ detail }: { detail: GameEventDetail }) {
  const [phase, setPhase] = useState<Phase>("boot");
  const [bootNonce, setBootNonce] = useState(0);
  const [bootError, setBootError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [moves, setMoves] = useState<GameMove[]>([]);
  const [flashCards, setFlashCards] = useState<number[]>([]);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [submitResult, setSubmitResult] = useState<SubmitScoreResult | null>(null);
  const [submittedAttempt, setSubmittedAttempt] = useState<number | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let active = true;

    async function boot() {
      const stored = loadStored(detail.id);
      if (!stored) {
        if (active) setPhase("idle");
        return;
      }
      if (active) setPhase("boot");
      const result = await apiRequest<ResumeSessionView>(
        `/api/v1/game-sessions/${encodeURIComponent(stored.sessionId)}?token=${encodeURIComponent(stored.token)}`,
      );
      if (!active) return;
      if (!result.ok) {
        if (
          result.code === "NOT_FOUND" ||
          result.code === "INVALID_SESSION_TOKEN" ||
          result.status === 403 ||
          result.status === 404
        ) {
          clearStored(detail.id);
          setNotice(
            "Your saved attempt could not be resumed. You can start a new attempt if you have one left.",
          );
          setPhase("idle");
          return;
        }
        setBootError(result.message);
        setPhase("error");
        return;
      }
      const resumed = result.data;
      if (resumed.status === "in_progress") {
        if (resumed.eventStatus !== "published" || !resumed.gameActive) {
          clearStored(detail.id);
          setNotice(
            resumed.eventStatus === "cancelled"
              ? "This game event was cancelled while your attempt was open."
              : "This event or game is no longer available for play.",
          );
          setPhase("idle");
          return;
        }
        const nextSession = sessionFromResume(resumed, stored.token);
        const rebuilt = rebuildGame(
          nextSession.gameType,
          nextSession.config,
          nextSession.seed,
          stored.moves,
        );
        setSession(nextSession);
        setState(rebuilt.state);
        setMoves(rebuilt.moves);
        setFlashCards([]);
        saveStored(detail.id, {
          sessionId: nextSession.id,
          token: nextSession.token,
          moves: rebuilt.moves,
        });
        setNowMs(Date.now());
        setPhase("playing");
        return;
      }
      clearStored(detail.id);
      if (resumed.status === "submitted") {
        setNotice(`This attempt was already submitted with a score of ${resumed.score ?? 0}.`);
      } else if (resumed.status === "expired") {
        setNotice("Your last attempt expired before it was submitted.");
      } else if (resumed.status === "flagged") {
        setNotice("Your last attempt was invalidated by score verification.");
      } else {
        setNotice("Your last attempt is no longer active.");
      }
      setPhase("idle");
    }

    void boot();
    return () => {
      active = false;
    };
  }, [detail.id, bootNonce]);

  useEffect(() => {
    if (phase !== "playing") return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (flashCards.length === 0) return;
    const timer = window.setTimeout(() => setFlashCards([]), 650);
    return () => window.clearTimeout(timer);
  }, [flashCards]);

  const deadlineMs = session
    ? Math.min(
        new Date(session.expiresAt).getTime(),
        new Date(session.submissionClosesAt).getTime(),
      )
    : 0;
  const effectiveNow = nowMs || (session ? new Date(session.startedAt).getTime() : 0);
  const expired = session !== null && effectiveNow >= deadlineMs;
  const submissionsOpen =
    session !== null && effectiveNow >= new Date(session.submissionOpensAt).getTime();
  const completed = state ? isCompleted(state.type, state) : false;
  const canInteract =
    phase === "playing" &&
    session !== null &&
    state !== null &&
    !completed &&
    !submitting &&
    !expired;

  async function startAttempt() {
    setStarting(true);
    setActionError(null);
    setNotice(null);
    const result = await apiRequest<CreatedGameSession>("/api/v1/game-sessions", {
      method: "POST",
      body: { eventId: detail.id },
    });
    setStarting(false);
    if (!result.ok) {
      setActionError(result.message);
      if (result.code === "ATTEMPT_LIMIT_REACHED") setPhase("idle");
      return;
    }
    const created = result.data;
    const nextSession = sessionFromCreated(created);
    const initial = createInitialState(created.gameType, created.config, created.seed);
    setSession(nextSession);
    setState(initial);
    setMoves([]);
    setFlashCards([]);
    setSubmitResult(null);
    setNowMs(Date.now());
    saveStored(detail.id, { sessionId: nextSession.id, token: nextSession.token, moves: [] });
    setPhase("playing");
  }

  const applyUserMove = useCallback(
    (move: GameMove) => {
      if (!session || !state || phase !== "playing" || submitting || expired) return;
      if (isCompleted(state.type, state)) return;
      if (moves.length >= MAX_MOVE_LOG_ENTRIES) return;
      const next = applyMove(session.gameType, session.config, session.seed, state, move);
      if (!next) return;

      if (
        session.gameType === "memory_match" &&
        move.type === "flip" &&
        state.type === "memory_match"
      ) {
        if (state.faceUp === null) {
          setFlashCards([]);
        } else if (state.cards[state.faceUp] !== state.cards[move.card]) {
          setFlashCards([state.faceUp, move.card]);
        } else {
          setFlashCards([]);
        }
      }

      const nextMoves = [...moves, move];
      setState(next);
      setMoves(nextMoves);
      saveStored(detail.id, { sessionId: session.id, token: session.token, moves: nextMoves });
    },
    [session, state, phase, submitting, expired, moves, detail.id],
  );

  useEffect(() => {
    if (phase !== "playing" || !state || state.type !== "2048" || !canInteract) return;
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
  }, [phase, state, canInteract, applyUserMove]);

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (session?.gameType !== "2048" || !canInteract) return;
    const touch = event.touches[0];
    if (!touch) return;
    touchStart.current = { x: touch.clientX, y: touch.clientY };
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (session?.gameType !== "2048" || !canInteract) return;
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

  async function submitAttempt() {
    if (!session || !state) return;
    setSubmitting(true);
    setActionError(null);
    const durationMs = Math.round(
      Math.max(0, Math.min(86_400_000, Date.now() - new Date(session.startedAt).getTime())),
    );
    const result = await apiRequest<SubmitScoreResult>(
      `/api/v1/game-sessions/${encodeURIComponent(session.id)}/submit`,
      {
        method: "POST",
        body: { token: session.token, moves, durationMs },
      },
    );
    setSubmitting(false);
    if (!result.ok) {
      if (result.code && FATAL_SUBMIT_CODES.has(result.code)) {
        clearStored(detail.id);
        setSession(null);
        setState(null);
        setMoves([]);
        setFlashCards([]);
        setNotice(result.message);
        setPhase("idle");
      } else {
        setActionError(result.message);
      }
      return;
    }
    clearStored(detail.id);
    setSubmitResult(result.data);
    setSubmittedAttempt(session.attemptNumber);
    setSession(null);
    setState(null);
    setMoves([]);
    setFlashCards([]);
    setPhase("submitted");
  }

  if (phase === "boot") {
    return <LoadingState label="Loading your attempt…" />;
  }

  if (phase === "error") {
    return (
      <ErrorState
        title="Could not load your attempt"
        description={bootError ?? "Check your connection and try again."}
        onRetry={() => {
          setBootError(null);
          setPhase("boot");
          setBootNonce((value) => value + 1);
        }}
      />
    );
  }

  if (phase === "submitted" && submitResult) {
    return (
      <div className="game-player-panel game-result-panel">
        <div className="game-result-head">
          <Badge tone="success">Score verified</Badge>
          {submitResult.isNewBest ? <Badge tone="sun">New best</Badge> : null}
          <h2>Run submitted</h2>
          <p className="muted">
            {detail.title}
            {submittedAttempt !== null ? ` · Attempt ${submittedAttempt}` : ""}
          </p>
        </div>
        <div className="game-result-grid">
          <div>
            <span className="game-stat-label">Score</span>
            <strong className="game-stat-value">{submitResult.score}</strong>
          </div>
          <div>
            <span className="game-stat-label">Best score</span>
            <strong>{submitResult.bestScore}</strong>
          </div>
          <div>
            <span className="game-stat-label">Rank</span>
            <strong>#{submitResult.rank}</strong>
          </div>
          <div>
            <span className="game-stat-label">Attempts left</span>
            <strong>{submitResult.attemptsRemaining}</strong>
          </div>
        </div>
        <p className="field-hint">
          The server replayed your moves from the same seed before accepting this score.
        </p>
        <div className="row">
          <Link
            href={`/games/events/${detail.id}`}
            className={cn(buttonVariants({ variant: "primary" }))}
          >
            Back to event
          </Link>
          <Link href="/games" className={cn(buttonVariants({ variant: "ghost" }))}>
            All games
          </Link>
        </div>
      </div>
    );
  }

  if (phase === "idle") {
    const blockedReason = detail.viewer.playBlockedReason;
    const canStartNew = detail.viewer.canPlay && detail.viewer.attemptsRemaining > 0;
    return (
      <div className="game-player-panel">
        <div className="game-player-idle">
          <h2>{detail.game.name}</h2>
          <p className="muted">{detail.title}</p>
          <p>
            Attempts used: <strong>{detail.viewer.attemptsUsed}</strong> / {detail.attemptLimit}
            {detail.viewer.bestScore !== null ? (
              <>
                {" · "}Best score: <strong>{detail.viewer.bestScore}</strong>
              </>
            ) : null}
          </p>
          {notice ? (
            <p className="form-notice" role="status">
              {notice}
            </p>
          ) : null}
          {actionError ? (
            <p className="field-error" role="alert">
              {actionError}
            </p>
          ) : null}
          {canStartNew ? (
            <div className="row">
              <Button variant="primary" onClick={() => void startAttempt()} disabled={starting}>
                {starting
                  ? "Starting…"
                  : `Start attempt ${detail.viewer.attemptsUsed + 1} of ${detail.attemptLimit}`}
              </Button>
            </div>
          ) : detail.viewer.canPlay && detail.viewer.hasInProgressSession ? (
            <p className="field-hint">
              You already have an attempt in progress. Resume it from the browser where you started
              it, or wait for it to expire before starting another.
            </p>
          ) : (
            <div className="state-box state-denied" role="status">
              <h3>Play is unavailable</h3>
              <p>
                {blockedReason
                  ? (PLAY_BLOCKED_LABELS[blockedReason] ?? "You cannot start this event right now.")
                  : "You cannot start this event right now."}
              </p>
              {blockedReason === "NOT_ZONE_MEMBER" && detail.zone ? (
                <Link
                  href={`/zones/${detail.zone.slug}`}
                  className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
                >
                  Open {detail.zone.name}
                </Link>
              ) : null}
            </div>
          )}
          <div className="row">
            <Link
              href={`/games/events/${detail.id}`}
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Back to event
            </Link>
          </div>
        </div>
        <div className="game-rules-box">
          <h3>How to play</h3>
          <p style={{ whiteSpace: "pre-line" }}>{detail.game.rules}</p>
        </div>
      </div>
    );
  }

  if (phase !== "playing" || !session || !state) {
    return (
      <div className="state-box">
        <h3>Nothing to play right now</h3>
        <Link
          href={`/games/events/${detail.id}`}
          className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
        >
          Back to event
        </Link>
      </div>
    );
  }

  const liveScore = scoreState(session.gameType, session.config, state);
  const remainingMs = Math.max(0, deadlineMs - effectiveNow);
  const memoryDisabled = !canInteract || flashCards.length > 0;

  return (
    <div className="game-player-panel">
      <div className="game-player-bar">
        <div>
          <h2>{detail.game.name}</h2>
          <p className="muted">
            {detail.title} · Attempt {session.attemptNumber} of {detail.attemptLimit}
          </p>
        </div>
        <div className="game-player-stats">
          <div>
            <span className="game-stat-label">Time left</span>
            <strong className={remainingMs < 60_000 ? "game-timer-low" : undefined}>
              {formatRemaining(remainingMs)}
            </strong>
          </div>
          <div>
            <span className="game-stat-label">Score</span>
            <strong>{liveScore}</strong>
          </div>
          <div>
            <span className="game-stat-label">{moveLabelFor(state)}</span>
            <strong>{moveCountFor(state)}</strong>
          </div>
        </div>
      </div>

      {expired ? (
        <div className="state-box state-denied" role="status">
          <h3>Time is up for this attempt</h3>
          <p>
            The attempt can no longer be played or submitted. Start another attempt if you have one
            left.
          </p>
          <div className="row">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                clearStored(detail.id);
                setSession(null);
                setState(null);
                setMoves([]);
                setNotice("That attempt expired before submission.");
                setPhase("idle");
              }}
            >
              Start fresh
            </Button>
            <Link
              href={`/games/events/${detail.id}`}
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Back to event
            </Link>
          </div>
        </div>
      ) : null}

      {completed && !expired ? (
        <div className="game-complete-banner" role="status">
          <Badge tone="sun">{completionText(state)}</Badge>
          <p>
            Final score: <strong>{liveScore}</strong>
          </p>
          {!submissionsOpen ? (
            <p className="field-hint">
              Submissions open <LocalDateTime value={session.submissionOpensAt} />.
            </p>
          ) : null}
          <div className="row">
            <Button
              variant="primary"
              onClick={() => void submitAttempt()}
              disabled={submitting || !submissionsOpen}
            >
              {submitting ? "Verifying run…" : "Submit score"}
            </Button>
            <Link
              href={`/games/events/${detail.id}`}
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Leave without submitting
            </Link>
          </div>
          <p className="field-hint">
            Your move log is replayed on the server from the same seed before the score is saved.
          </p>
        </div>
      ) : null}

      {actionError ? (
        <p className="field-error" role="alert">
          {actionError}
        </p>
      ) : null}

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
            size={typeof session.config.size === "number" ? session.config.size : 3}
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

      <details className="game-rules-box">
        <summary>Game rules</summary>
        <p style={{ whiteSpace: "pre-line" }}>{detail.game.rules}</p>
      </details>

      <div className="row">
        <Link
          href={`/games/events/${detail.id}`}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          Back to event
        </Link>
      </div>
    </div>
  );
}
