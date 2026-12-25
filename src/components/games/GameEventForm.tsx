"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError, type ApiFailure } from "@/lib/client-api";
import type { GameEventDetail, GameSummary, ManagedZoneOption } from "@/modules/games/types";

function subscribeToNothing(): () => void {
  return () => undefined;
}

function detectLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

interface GameEventFormProps {
  games: GameSummary[];
  zones: ManagedZoneOption[];
  isPlatformAdmin: boolean;
  initialGameId?: string;
  initialZoneId?: string;
}

export function GameEventForm({
  games,
  zones,
  isPlatformAdmin,
  initialGameId,
  initialZoneId,
}: GameEventFormProps) {
  const router = useRouter();
  const [zoneId, setZoneId] = useState(() => {
    if (initialZoneId && zones.some((zone) => zone.id === initialZoneId)) return initialZoneId;
    return zones[0]?.id ?? (isPlatformAdmin ? "" : "");
  });
  const [gameId, setGameId] = useState(() => {
    if (initialGameId && games.some((game) => game.id === initialGameId)) return initialGameId;
    return games[0]?.id ?? "";
  });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eligibility, setEligibility] = useState("");
  const [timezoneInput, setTimezone] = useState<string | null>(null);
  const detectedTimezone = useSyncExternalStore(
    subscribeToNothing,
    detectLocalTimezone,
    () => "UTC",
  );
  const timezone = timezoneInput ?? detectedTimezone;
  const [startLocal, setStartLocal] = useState("");
  const [endLocal, setEndLocal] = useState("");
  const [submissionOpensLocal, setSubmissionOpensLocal] = useState("");
  const [submissionClosesLocal, setSubmissionClosesLocal] = useState("");
  const [attemptLimit, setAttemptLimit] = useState("3");
  const [recognition, setRecognition] = useState("");
  const [cancellationPolicy, setCancellationPolicy] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  function err(field: string): string | undefined {
    return failure ? firstFieldError(failure, field) : undefined;
  }

  async function submit() {
    setBusy(true);
    setFailure(null);
    const payload = {
      zoneId: zoneId === "" ? null : zoneId,
      gameId,
      title,
      description,
      eligibility: eligibility.trim() || undefined,
      timezone: timezone.trim() || "UTC",
      startLocal,
      endLocal,
      submissionOpensLocal,
      submissionClosesLocal,
      attemptLimit: Number(attemptLimit),
      recognition,
      cancellationPolicy,
    };
    const result = await apiRequest<GameEventDetail>("/api/v1/game-events", {
      method: "POST",
      body: payload,
    });
    setBusy(false);
    if (!result.ok) {
      setFailure(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    router.push(`/games/events/${result.data.id}`);
    router.refresh();
  }

  return (
    <form
      className="form-grid games-event-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FormErrorSummary title="We could not schedule this game event" failure={failure} />

      <div className="form-row">
        <div className="field">
          <Label htmlFor="game-event-zone">Where</Label>
          <Select
            id="game-event-zone"
            value={zoneId}
            onChange={(event) => setZoneId(event.target.value)}
            disabled={busy}
          >
            {zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name} ({zone.role})
              </option>
            ))}
            {isPlatformAdmin ? <option value="">Platform-wide event</option> : null}
          </Select>
          {err("zoneId") ? <p className="field-error">{err("zoneId")}</p> : null}
          <p className="field-hint">
            {isPlatformAdmin
              ? "Platform-wide events can be joined by any onboarded member."
              : "Only Zones you own or lead are shown."}
          </p>
        </div>
        <div className="field">
          <Label htmlFor="game-event-game">Game</Label>
          <Select
            id="game-event-game"
            value={gameId}
            onChange={(event) => setGameId(event.target.value)}
            disabled={busy}
          >
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.name}
              </option>
            ))}
          </Select>
          {err("gameId") ? <p className="field-error">{err("gameId")}</p> : null}
        </div>
      </div>

      <div className="field">
        <Label htmlFor="game-event-title">Event title</Label>
        <Input
          id="game-event-title"
          value={title}
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
          disabled={busy}
          placeholder="Friday Night 2048 Sprint"
        />
        {err("title") ? <p className="field-error">{err("title")}</p> : null}
      </div>

      <div className="field">
        <Label htmlFor="game-event-description">Description</Label>
        <Textarea
          id="game-event-description"
          value={description}
          maxLength={3000}
          rows={4}
          onChange={(event) => setDescription(event.target.value)}
          disabled={busy}
          placeholder="Explain the goal, vibe and how winners are recognized."
        />
        {err("description") ? <p className="field-error">{err("description")}</p> : null}
      </div>

      <div className="field">
        <Label htmlFor="game-event-eligibility">Eligibility (optional)</Label>
        <Input
          id="game-event-eligibility"
          value={eligibility}
          maxLength={300}
          onChange={(event) => setEligibility(event.target.value)}
          disabled={busy}
          placeholder="Open to everyone in the Zone"
        />
        {err("eligibility") ? <p className="field-error">{err("eligibility")}</p> : null}
      </div>

      <div className="field">
        <Label htmlFor="game-event-timezone">Timezone</Label>
        <Input
          id="game-event-timezone"
          value={timezone}
          maxLength={64}
          onChange={(event) => setTimezone(event.target.value)}
          disabled={busy}
          placeholder="Europe/Berlin"
        />
        {err("timezone") ? <p className="field-error">{err("timezone")}</p> : null}
        <p className="field-hint">Times below are wall-clock times in this IANA timezone.</p>
      </div>

      <div className="form-row">
        <div className="field">
          <Label htmlFor="game-event-start">Starts</Label>
          <Input
            id="game-event-start"
            type="datetime-local"
            value={startLocal}
            onChange={(event) => setStartLocal(event.target.value)}
            disabled={busy}
          />
          {err("startLocal") ? <p className="field-error">{err("startLocal")}</p> : null}
        </div>
        <div className="field">
          <Label htmlFor="game-event-end">Ends</Label>
          <Input
            id="game-event-end"
            type="datetime-local"
            value={endLocal}
            onChange={(event) => setEndLocal(event.target.value)}
            disabled={busy}
          />
          {err("endLocal") ? <p className="field-error">{err("endLocal")}</p> : null}
        </div>
      </div>

      <div className="form-row">
        <div className="field">
          <Label htmlFor="game-event-opens">Submissions open</Label>
          <Input
            id="game-event-opens"
            type="datetime-local"
            value={submissionOpensLocal}
            onChange={(event) => setSubmissionOpensLocal(event.target.value)}
            disabled={busy}
          />
          {err("submissionOpensLocal") ? (
            <p className="field-error">{err("submissionOpensLocal")}</p>
          ) : null}
        </div>
        <div className="field">
          <Label htmlFor="game-event-closes">Submissions close</Label>
          <Input
            id="game-event-closes"
            type="datetime-local"
            value={submissionClosesLocal}
            onChange={(event) => setSubmissionClosesLocal(event.target.value)}
            disabled={busy}
          />
          {err("submissionClosesLocal") ? (
            <p className="field-error">{err("submissionClosesLocal")}</p>
          ) : null}
        </div>
      </div>

      <div className="form-row">
        <div className="field">
          <Label htmlFor="game-event-attempts">Attempts per player</Label>
          <Input
            id="game-event-attempts"
            type="number"
            min={1}
            max={20}
            value={attemptLimit}
            onChange={(event) => setAttemptLimit(event.target.value)}
            disabled={busy}
          />
          {err("attemptLimit") ? <p className="field-error">{err("attemptLimit")}</p> : null}
        </div>
        <div className="field">
          <Label htmlFor="game-event-recognition">Recognition</Label>
          <Input
            id="game-event-recognition"
            value={recognition}
            maxLength={500}
            onChange={(event) => setRecognition(event.target.value)}
            disabled={busy}
            placeholder="Top 3 appear on the Zone leaderboard"
          />
          {err("recognition") ? <p className="field-error">{err("recognition")}</p> : null}
        </div>
      </div>

      <div className="field">
        <Label htmlFor="game-event-policy">Cancellation policy</Label>
        <Textarea
          id="game-event-policy"
          value={cancellationPolicy}
          maxLength={500}
          rows={2}
          onChange={(event) => setCancellationPolicy(event.target.value)}
          disabled={busy}
          placeholder="If the event is cancelled, no scores count and zones are notified in-app."
        />
        {err("cancellationPolicy") ? (
          <p className="field-error">{err("cancellationPolicy")}</p>
        ) : null}
      </div>

      <div className="form-actions">
        <Button type="submit" variant="primary" disabled={busy || !gameId}>
          {busy ? "Scheduling…" : "Schedule event"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push("/games")} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
