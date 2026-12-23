import Link from "next/link";
import { CalendarDays, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LocalDateTime } from "@/components/quests/LocalDateTime";
import { GAME_TYPE_LABELS, type GameEventSummary } from "@/modules/games/types";

function eventPhase(
  event: GameEventSummary,
  now: Date,
): { label: string; tone: "success" | "sun" | "danger" | "lilac" | "ink" } {
  if (event.status === "cancelled") return { label: "Cancelled", tone: "danger" };
  if (event.status === "draft") return { label: "Draft", tone: "ink" };
  const current = now.getTime();
  const starts = new Date(event.startsAt).getTime();
  const ends = new Date(event.endsAt).getTime();
  const closes = new Date(event.submissionClosesAt).getTime();
  if (current > ends && current > closes) return { label: "Ended", tone: "ink" };
  if (current > ends) return { label: "Play closed", tone: "lilac" };
  if (current < starts) return { label: "Upcoming", tone: "sun" };
  return { label: "Live", tone: "success" };
}

export function GameEventCard({
  event,
  now = new Date(),
}: {
  event: GameEventSummary;
  now?: Date;
}) {
  const phase = eventPhase(event, now);
  return (
    <article className="game-event-card">
      <div className="game-event-card-main">
        <div className="game-event-card-top">
          <div className="zone-tags">
            <Badge tone={phase.tone}>{phase.label}</Badge>
            <Badge tone="lilac">{GAME_TYPE_LABELS[event.gameType]}</Badge>
            {event.zoneName ? (
              <Badge tone="pink">{event.zoneName}</Badge>
            ) : (
              <Badge tone="brand">Platform-wide</Badge>
            )}
          </div>
          <span className="muted game-event-card-game">{event.gameName}</span>
        </div>
        <h3>
          <Link href={`/games/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p className="game-event-card-desc">{event.description}</p>
        <div className="game-event-card-meta">
          <span>
            <CalendarDays size={14} aria-hidden="true" />
            <LocalDateTime value={event.startsAt} /> → <LocalDateTime value={event.endsAt} />
          </span>
          <span>
            <Users size={14} aria-hidden="true" />
            {event.participantCount} {event.participantCount === 1 ? "player" : "players"}
          </span>
          <span>
            {event.attemptLimit} {event.attemptLimit === 1 ? "attempt" : "attempts"} each
          </span>
        </div>
      </div>
      <div className="game-event-card-action">
        <Link href={`/games/events/${event.id}`} className="btn btn-primary btn-sm">
          View event
        </Link>
      </div>
    </article>
  );
}
