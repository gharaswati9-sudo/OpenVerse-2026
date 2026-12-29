import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock, Repeat, ShieldCheck, Trophy } from "lucide-react";
import { CancelEventButton } from "@/components/games/CancelEventButton";
import { GameReport } from "@/components/games/GameReport";
import { ScoreAdjustForm } from "@/components/games/ScoreAdjustForm";
import { SafetyNotice } from "@/components/safety/SafetyNotice";
import { LocalDateTime } from "@/components/quests/LocalDateTime";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as gamesService from "@/modules/games/service";
import {
  GAME_DIFFICULTY_LABELS,
  GAME_TYPE_LABELS,
  type GameEventStatus,
} from "@/modules/games/types";

interface GameEventPageProps {
  params: Promise<{ id: string }>;
}

const STATUS_LABELS: Record<GameEventStatus, string> = {
  draft: "Draft",
  published: "Published",
  cancelled: "Cancelled",
};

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

export async function generateMetadata({ params }: GameEventPageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Game event ${id.slice(0, 8)}` };
}

export default async function GameEventPage({ params }: GameEventPageProps) {
  const { id } = await params;
  const session = await requireOnboardedSession();
  const detail = await gamesService.getGameEventDetail(session.userId, id);
  if (!detail) notFound();
  const platformRole = await gamesService.getViewerPlatformRole(session.userId);
  const isAdmin = platformRole === "admin";

  const canPlayNow = detail.viewer.canPlay;
  const blockedLabel = detail.viewer.playBlockedReason
    ? (PLAY_BLOCKED_LABELS[detail.viewer.playBlockedReason] ?? "You cannot play right now.")
    : null;

  return (
    <div className="page games-page">
      <div className="community-head">
        <div>
          <Link href="/games" className="text-link games-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            Games
          </Link>
          <h1>{detail.title}</h1>
          <div className="zone-tags" style={{ marginTop: 8 }}>
            <Badge
              tone={
                detail.status === "cancelled"
                  ? "danger"
                  : detail.status === "draft"
                    ? "ink"
                    : "success"
              }
            >
              {STATUS_LABELS[detail.status]}
            </Badge>
            <Badge tone="pink">{GAME_TYPE_LABELS[detail.gameType]}</Badge>
            <Badge tone="lilac">{GAME_DIFFICULTY_LABELS[detail.gameDifficulty]}</Badge>
            {detail.zone ? (
              <Link href={`/zones/${detail.zone.slug}`} className="tag tag-brand">
                {detail.zone.name}
              </Link>
            ) : (
              <Badge tone="brand">Platform-wide</Badge>
            )}
          </div>
        </div>
      </div>

      {detail.status === "cancelled" ? (
        <div className="state-box state-denied" role="status">
          <h3>This game event was cancelled</h3>
          <p>
            {detail.cancelledReason
              ? `Reason: ${detail.cancelledReason}`
              : "The organizer cancelled this event."}
          </p>
        </div>
      ) : null}

      <SafetyNotice />

      <div className="detail-grid">
        <div className="stack" style={{ gap: 22 }}>
          <Card>
            <div className="detail-section">
              <h2>Event details</h2>
              <p style={{ whiteSpace: "pre-line", margin: 0 }}>{detail.description}</p>
              <div className="game-event-detail-meta">
                <span>
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>
                    Starts <LocalDateTime value={detail.startsAt} />
                  </span>
                </span>
                <span>
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>
                    Ends <LocalDateTime value={detail.endsAt} />
                  </span>
                </span>
                <span>
                  <Clock size={16} aria-hidden="true" />
                  <span>
                    Submissions: <LocalDateTime value={detail.submissionOpensAt} /> →{" "}
                    <LocalDateTime value={detail.submissionClosesAt} />
                  </span>
                </span>
                <span>
                  <Repeat size={16} aria-hidden="true" />
                  <span>
                    {detail.attemptLimit} {detail.attemptLimit === 1 ? "attempt" : "attempts"} per
                    player
                  </span>
                </span>
                <span>
                  <Clock size={16} aria-hidden="true" />
                  <span>Times scheduled in {detail.timezone}</span>
                </span>
              </div>
              {detail.eligibility ? (
                <p style={{ margin: 0 }}>
                  <strong>Eligibility:</strong> {detail.eligibility}
                </p>
              ) : null}
              <p style={{ margin: 0 }}>
                <Trophy size={15} aria-hidden="true" /> <strong>Recognition:</strong>{" "}
                {detail.recognition}
              </p>
              <p style={{ margin: 0 }}>
                <ShieldCheck size={15} aria-hidden="true" /> <strong>Cancellation policy:</strong>{" "}
                {detail.cancellationPolicy}
              </p>
              <p className="field-hint" style={{ margin: 0 }}>
                Ties break by best score, then earliest verified submission time.
              </p>
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <div className="section-head">
                <h2 id="standings">Leaderboard (top 100)</h2>
                <span className="muted">
                  {detail.standings.length} {detail.standings.length === 1 ? "score" : "scores"}
                </span>
              </div>
              {detail.standings.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  No verified scores yet. Finish a run to claim the first spot.
                </p>
              ) : (
                <div className="standings-table-wrap">
                  <table className="standings-table">
                    <thead>
                      <tr>
                        <th scope="col">Rank</th>
                        <th scope="col">Player</th>
                        <th scope="col">Best score</th>
                        <th scope="col">Attempts</th>
                        <th scope="col">First submitted</th>
                        {isAdmin ? <th scope="col">Admin</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.standings.map((standing) => (
                        <tr
                          key={standing.scoreId}
                          className={standing.isViewer ? "is-viewer" : undefined}
                        >
                          <td className="standing-rank">#{standing.rank}</td>
                          <td>
                            <span className="standing-player">
                              <Avatar src={standing.image} name={standing.displayName} size="sm" />
                              <span>
                                <Link href={`/u/${standing.username}`}>{standing.displayName}</Link>
                                <small>@{standing.username}</small>
                              </span>
                            </span>
                          </td>
                          <td>
                            <strong>{standing.bestScore}</strong>
                            {standing.adjustmentCount > 0 ? (
                              <Badge tone="sun" className="standing-adjusted">
                                adjusted ×{standing.adjustmentCount}
                              </Badge>
                            ) : null}
                          </td>
                          <td>{standing.attemptsUsed}</td>
                          <td>
                            {standing.firstSubmittedAt ? (
                              <LocalDateTime value={standing.firstSubmittedAt} />
                            ) : (
                              "—"
                            )}
                          </td>
                          {isAdmin ? (
                            <td>
                              <ScoreAdjustForm
                                eventId={detail.id}
                                scoreId={standing.scoreId}
                                currentScore={standing.bestScore}
                                displayName={standing.displayName}
                              />
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <div className="section-head">
                <h2>{detail.game.name}</h2>
                <Link href={`/games/${detail.game.slug}`} className="text-link">
                  Game page
                </Link>
              </div>
              <p style={{ whiteSpace: "pre-line", margin: 0 }}>{detail.game.rules}</p>
            </div>
          </Card>
        </div>

        <aside className="stack" style={{ gap: 18 }}>
          <Card>
            <div className="detail-section">
              <h2>Your run</h2>
              {detail.status !== "cancelled" ? (
                canPlayNow ? (
                  <Link
                    href={`/games/events/${detail.id}/play`}
                    className={cn(buttonVariants({ variant: "primary", block: true }))}
                  >
                    {detail.viewer.hasInProgressSession ? "Resume attempt" : "Play now"}
                  </Link>
                ) : (
                  <p className="field-hint" style={{ margin: 0 }}>
                    {blockedLabel ?? "You cannot play right now."}
                    {detail.viewer.playBlockedReason === "NOT_ZONE_MEMBER" && detail.zone ? (
                      <>
                        {" "}
                        <Link href={`/zones/${detail.zone.slug}`} className="text-link">
                          Open {detail.zone.name}
                        </Link>
                        .
                      </>
                    ) : null}
                  </p>
                )
              ) : (
                <p className="field-hint" style={{ margin: 0 }}>
                  Cancelled events cannot be played.
                </p>
              )}
              <dl className="game-viewer-stats">
                <div>
                  <dt>Attempts used</dt>
                  <dd>
                    {detail.viewer.attemptsUsed} / {detail.attemptLimit}
                  </dd>
                </div>
                <div>
                  <dt>Attempts left</dt>
                  <dd>{detail.viewer.attemptsRemaining}</dd>
                </div>
                <div>
                  <dt>Your best score</dt>
                  <dd>{detail.viewer.bestScore ?? "—"}</dd>
                </div>
                <div>
                  <dt>Active attempt</dt>
                  <dd>{detail.viewer.hasInProgressSession ? "In progress" : "None"}</dd>
                </div>
              </dl>
            </div>
          </Card>

          {detail.viewer.canManage ? (
            <Card>
              <div className="detail-section">
                <h2>Organizer</h2>
                <p className="field-hint" style={{ margin: 0 }}>
                  Scheduled by {detail.creatorDisplayName ?? detail.creatorUsername ?? "a member"}.
                  Cancelling notifies participants and closes the event immediately.
                </p>
                {isAdmin ? (
                  <Link
                    href="/admin/games"
                    className={cn(buttonVariants({ variant: "ghost", block: true }))}
                  >
                    Manage game catalog
                  </Link>
                ) : null}
                {detail.viewer.canCancel ? <CancelEventButton eventId={detail.id} /> : null}
              </div>
            </Card>
          ) : null}

          <Card>
            <div className="detail-section">
              <h2>Keep it fair</h2>
              <p className="field-hint" style={{ margin: 0 }}>
                Scores are verified by replaying the move log. If something is wrong with this
                event, tell moderators without revealing it to other players.
              </p>
              <GameReport eventId={detail.id} />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
