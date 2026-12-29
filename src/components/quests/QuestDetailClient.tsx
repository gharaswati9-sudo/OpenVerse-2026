"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { QuestDetail } from "@/modules/quests/service";
import { apiRequest, firstFieldError, type ApiResult } from "@/lib/client-api";
import { formatUtcDateTime } from "@/lib/time";
import { LocalDateTime } from "@/components/quests/LocalDateTime";
import { EvidenceUpload } from "@/components/uploads/EvidenceUpload";

type QuestStatus = QuestDetail["transitions"][number];

interface QuestDetailClientProps {
  detail: QuestDetail;
  viewerId: string;
  uploadsEnabled: boolean;
}

const TRANSITION_LABELS: Partial<Record<QuestStatus, string>> = {
  scheduled: "Schedule quest",
  published: "Publish quest",
  open: "Open quest",
  in_progress: "Start quest",
  submissions_closed: "Close submissions",
  review: "Start review",
  voting: "Start voting",
  archived: "Archive quest",
};

const VOTE_MODE_LABELS: Record<string, string> = {
  none: "Judge-only (no community vote)",
  community: "Community vote",
  hybrid: "Hybrid weighted judging",
};

const REVIEW_DECISION_LABELS: Record<string, string> = {
  approved: "Approve",
  needs_changes: "Request changes",
  rejected: "Reject",
  hidden: "Hide",
};

function splitEvidence(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function QuestDetailClient({ detail, viewerId, uploadsEnabled }: QuestDetailClientProps) {
  const router = useRouter();
  const [saving, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const busy = saving || refreshing;
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  async function run<T>(work: () => Promise<ApiResult<T>>, successText: string) {
    setBusy(true);
    setMessage(null);
    const result = await work();
    setBusy(false);
    if (!result.ok) {
      setMessage({
        tone: "error",
        text: firstFieldError(result, "reason") ?? result.message,
      });
      return false;
    }
    setMessage({ tone: "info", text: successText });
    startTransition(() => router.refresh());
    return true;
  }

  async function transition(status: QuestStatus) {
    await run(
      () =>
        apiRequest(`/api/v1/quests/${detail.id}/transition`, { method: "POST", body: { status } }),
      `Quest moved to ${status.replaceAll("_", " ")}.`,
    );
  }

  async function cancelQuest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
    await run(
      () =>
        apiRequest(`/api/v1/quests/${detail.id}/transition`, {
          method: "POST",
          body: { status: "cancelled", reason },
        }),
      "Quest cancelled. Participants will see a visible notice on this page.",
    );
  }

  async function adjustResult(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const reason = String(new FormData(formElement).get("reason") ?? "");
    const ok = await run(
      () =>
        apiRequest(`/api/v1/quests/${detail.id}/adjust`, {
          method: "POST",
          body: { reason, changes: { note: "Admin adjustment recorded from quest page." } },
        }),
      "Result adjustment saved and audited.",
    );
    if (ok) formElement.reset();
  }

  async function finalizeQuest() {
    if (
      !window.confirm(
        "Finalize this quest? Results, XP and badges are written once and stay auditable.",
      )
    ) {
      return;
    }
    await run(
      () => apiRequest(`/api/v1/quests/${detail.id}/finalize`, { method: "POST", body: {} }),
      "Quest finalized. Results and XP are now visible.",
    );
  }

  async function joinQuest(action: "join" | "leave") {
    await run(
      () => apiRequest(`/api/v1/quests/${detail.id}/join`, { method: "POST", body: { action } }),
      action === "join" ? "You joined the quest." : "You left the quest.",
    );
  }

  async function addComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const body = String(new FormData(formElement).get("body") ?? "");
    const ok = await run(
      () => apiRequest(`/api/v1/quests/${detail.id}/comments`, { method: "POST", body: { body } }),
      "Comment added.",
    );
    if (ok) formElement.reset();
  }

  async function amendQuest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body: Record<string, unknown> = {
      reason: String(form.get("reason") ?? ""),
    };
    const rules = String(form.get("rules") ?? "").trim();
    const rewards = String(form.get("rewards") ?? "").trim();
    if (rules) body.rules = rules;
    if (rewards) body.rewards = rewards;
    const ok = await run(
      () => apiRequest(`/api/v1/quests/${detail.id}/amend`, { method: "POST", body }),
      "Amendment saved with a visible notice for participants.",
    );
    if (ok) formElement.reset();
  }

  async function createTeam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = {
      questInstanceId: detail.id,
      name: String(form.get("name") ?? ""),
      purpose: String(form.get("purpose") ?? ""),
      capacity: String(form.get("capacity") ?? "").trim() || null,
      skillsSought: String(form.get("skillsSought") ?? "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    };
    const ok = await run(
      () => apiRequest("/api/v1/teams", { method: "POST", body }),
      "Team created.",
    );
    if (ok) formElement.reset();
  }

  async function teamAction(teamId: string, action: "join" | "leave") {
    await run(
      () => apiRequest(`/api/v1/teams/${teamId}`, { method: "POST", body: { action } }),
      action === "join" ? "You joined the team." : "You left the team.",
    );
  }

  async function inviteMember(event: React.FormEvent<HTMLFormElement>, teamId: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const inviteeId = String(new FormData(formElement).get("inviteeId") ?? "");
    const ok = await run(
      () =>
        apiRequest(`/api/v1/teams/${teamId}/invitations`, { method: "POST", body: { inviteeId } }),
      "Team invitation sent.",
    );
    if (ok) formElement.reset();
  }

  async function respondInvitation(invitationId: string, action: "accept" | "decline") {
    await run(
      () =>
        apiRequest(`/api/v1/teams/invitations/${invitationId}`, {
          method: "POST",
          body: { action },
        }),
      action === "accept" ? "Invitation accepted." : "Invitation declined.",
    );
  }

  async function transferLeadership(event: React.FormEvent<HTMLFormElement>, teamId: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const toUserId = String(new FormData(formElement).get("toUserId") ?? "");
    const ok = await run(
      () => apiRequest(`/api/v1/teams/${teamId}/transfer`, { method: "POST", body: { toUserId } }),
      "Team leadership transferred.",
    );
    if (ok) formElement.reset();
  }

  async function submitEvidence(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = {
      title: String(form.get("title") ?? ""),
      textContent: String(form.get("textContent") ?? ""),
      projectUrl: String(form.get("projectUrl") ?? ""),
      evidence: splitEvidence(form.get("evidence")),
      contribution: String(form.get("contribution") ?? ""),
      teamId: String(form.get("teamId") ?? "") || undefined,
    };
    const ok = await run(
      () => apiRequest(`/api/v1/quests/${detail.id}/submit`, { method: "POST", body }),
      "Evidence submitted for review.",
    );
    if (ok) formElement.reset();
  }

  async function reviewSubmission(event: React.FormEvent<HTMLFormElement>, submissionId: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = {
      decision: String(form.get("decision") ?? ""),
      reason: String(form.get("reason") ?? ""),
    };
    const ok = await run(
      () => apiRequest(`/api/v1/submissions/${submissionId}/review`, { method: "POST", body }),
      "Review saved.",
    );
    if (ok) formElement.reset();
  }

  async function withdrawSubmission(submissionId: string) {
    await run(
      () =>
        apiRequest(`/api/v1/submissions/${submissionId}/withdraw`, { method: "POST", body: {} }),
      "Submission withdrawn.",
    );
  }

  async function vote(submissionId: string) {
    await run(
      () =>
        apiRequest(`/api/v1/quests/${detail.id}/vote`, {
          method: "POST",
          body: { submissionId },
        }),
      "Vote recorded. You can change your vote until the deadline.",
    );
  }

  const transitionTargets = detail.transitions.filter(
    (target) => target !== "cancelled" && target !== "finalized",
  );
  const viewerTeamIds = new Set(
    detail.teams.filter((team) => team.viewerMember).map((team) => team.id),
  );

  return (
    <div className="quest-detail">
      <div className="quest-back-row">
        <Link href="/quests" className="text-link">
          ← All quests and problems
        </Link>
        <Link href={`/zones/${detail.zoneSlug}`} className="text-link">
          Zone: {detail.zoneName}
        </Link>
      </div>

      {message ? (
        <div
          className={
            message.tone === "error"
              ? "form-status form-status-error"
              : "form-status form-status-info"
          }
          role={message.tone === "error" ? "alert" : "status"}
        >
          {message.text}
        </div>
      ) : null}

      {detail.notices.length > 0 ? (
        <section className="card quest-notices" aria-label="Quest notices">
          <h2>Notices</h2>
          <ul>
            {detail.notices.map((notice) => (
              <li key={notice.id}>
                <strong>
                  {notice.noticeType === "amendment" ? "Rules amended" : "Quest cancelled"}:
                </strong>{" "}
                {notice.message}
                <span className="muted"> ({formatUtcDateTime(notice.createdAt)})</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="quest-overview-grid">
        <section className="card quest-form quest-summary" aria-label="Quest details">
          <div className="quest-card-head">
            <span className="quest-status">{detail.statusLabel}</span>
            <span className="muted">
              {detail.questType} · {detail.format} · {detail.mode}
            </span>
          </div>
          <h1>{detail.title}</h1>
          <p className="lead">{detail.goal}</p>
          <p>{detail.brief}</p>
          <dl className="quest-facts">
            <div>
              <dt>Category</dt>
              <dd>{detail.category}</dd>
            </div>
            <div>
              <dt>Difficulty</dt>
              <dd>{detail.difficulty}</dd>
            </div>
            <div>
              <dt>Capacity</dt>
              <dd>{detail.capacity ?? "Unlimited"}</dd>
            </div>
            <div>
              <dt>Participants</dt>
              <dd>{detail.participantCount}</dd>
            </div>
            <div>
              <dt>Voting mode</dt>
              <dd>{VOTE_MODE_LABELS[detail.voteMode] ?? detail.voteMode}</dd>
            </div>
            <div>
              <dt>Submission deadline</dt>
              <dd>
                <LocalDateTime value={detail.submissionDeadline} />
              </dd>
            </div>
            <div>
              <dt>Voting deadline</dt>
              <dd>
                <LocalDateTime value={detail.votingDeadline} />
              </dd>
            </div>
            {detail.reviewDeadline ? (
              <div>
                <dt>Review deadline</dt>
                <dd>
                  <LocalDateTime value={detail.reviewDeadline} />
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Rewards</dt>
              <dd>{detail.rewards}</dd>
            </div>
            {detail.requiredSkills.length > 0 ? (
              <div>
                <dt>Required skills</dt>
                <dd>{detail.requiredSkills.join(", ")}</dd>
              </div>
            ) : null}
            {detail.eligibility ? (
              <div>
                <dt>Eligibility</dt>
                <dd>{detail.eligibility}</dd>
              </div>
            ) : null}
          </dl>
          <details className="quest-history quest-brief-details">
            <summary>Rules, deliverables and safety</summary>
            <dl className="quest-facts">
              <div>
                <dt>Rules</dt>
                <dd>{detail.rules}</dd>
              </div>
              <div>
                <dt>Deliverables</dt>
                <dd>{detail.deliverables}</dd>
              </div>
              <div>
                <dt>Evidence criteria</dt>
                <dd>{detail.evidenceCriteria}</dd>
              </div>
              <div>
                <dt>Safety guidance</dt>
                <dd>{detail.safetyGuidance}</dd>
              </div>
            </dl>
          </details>
          {detail.cancelledReason ? (
            <p className="field-error" role="status">
              Cancelled: {detail.cancelledReason}
            </p>
          ) : null}
        </section>

        {detail.viewerCanManage ? (
          <section className="card quest-form" aria-label="Quest lifecycle">
            <h2>Lifecycle</h2>
            <p className="muted">
              Status changes are checked on the server and written to the audit log.
            </p>
            <div className="action-bar">
              {transitionTargets.map((target) => (
                <button
                  key={target}
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() => void transition(target)}
                >
                  {TRANSITION_LABELS[target] ?? `Move to ${target.replaceAll("_", " ")}`}
                </button>
              ))}
              {detail.isFinalizeReady ? (
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  disabled={busy}
                  onClick={() => void finalizeQuest()}
                >
                  Finalize quest
                </button>
              ) : null}
            </div>
            {detail.transitions.includes("cancelled") ? (
              <form
                className="quest-inline-form"
                aria-label="Cancel quest"
                onSubmit={(event) => void cancelQuest(event)}
              >
                <label>
                  Cancellation reason
                  <input name="reason" required minLength={3} maxLength={500} disabled={busy} />
                </label>
                <button type="submit" className="btn btn-danger btn-sm" disabled={busy}>
                  Cancel quest
                </button>
              </form>
            ) : null}
            {detail.amendmentAllowed ? (
              <form
                className="quest-inline-form"
                aria-label="Amend quest"
                onSubmit={(event) => void amendQuest(event)}
              >
                <label>
                  Amendment reason
                  <input name="reason" required minLength={3} maxLength={500} disabled={busy} />
                </label>
                <label>
                  New rules (optional)
                  <textarea name="rules" minLength={10} maxLength={3000} rows={3} disabled={busy} />
                </label>
                <label>
                  New rewards (optional)
                  <input name="rewards" maxLength={500} disabled={busy} />
                </label>
                <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>
                  Save amendment
                </button>
              </form>
            ) : null}
            {detail.amendments.length > 0 ? (
              <details className="quest-history">
                <summary>Amendments ({detail.amendments.length})</summary>
                <ul>
                  {detail.amendments.map((amendment) => (
                    <li key={amendment.id}>
                      v{amendment.version}: {amendment.reason}
                      {amendment.actorName ? ` (${amendment.actorName})` : ""}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>
        ) : null}

        <section className="card quest-form" aria-label="Participation">
          <h2>Participation</h2>
          {!detail.viewerInZone ? (
            <p className="muted">
              You are not a member of this Zone yet.{" "}
              <Link href={`/zones/${detail.zoneSlug}`} className="text-link">
                Join the Zone
              </Link>{" "}
              before you join or comment on its quests.
            </p>
          ) : null}
          <div className="action-bar">
            {detail.isJoinable && !detail.viewerJoined && detail.viewerInZone ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() => void joinQuest("join")}
              >
                Join quest
              </button>
            ) : null}
            {detail.viewerJoined ? (
              <>
                <span className="quest-meta">
                  <span>You joined this quest</span>
                </span>
                {detail.isJoinable ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => void joinQuest("leave")}
                  >
                    Leave quest
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
          {detail.participants.length > 0 ? (
            <p className="muted">
              Participants:{" "}
              {detail.participants.map((item) => item.displayName ?? item.username).join(", ")}
            </p>
          ) : (
            <p className="muted">No participants yet.</p>
          )}
        </section>

        <section className="card quest-form" aria-label="Comments">
          <h2>Comments</h2>
          <p className="muted">Discuss this quest with its Zone members.</p>
          {detail.comments.length > 0 ? (
            <ul className="quest-comment-list" aria-label="Quest comments">
              {detail.comments.map((comment) => (
                <li key={comment.id}>
                  <strong>{comment.authorName}</strong>
                  <span className="muted"> {formatUtcDateTime(comment.createdAt)}</span>
                  <p>{comment.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No comments yet.</p>
          )}
          {detail.viewerInZone ? (
            <form
              className="quest-comment-form"
              aria-label="Add a comment"
              onSubmit={(event) => void addComment(event)}
            >
              <label>
                Add a comment
                <textarea name="body" required maxLength={2000} rows={3} disabled={busy} />
              </label>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                Post comment
              </button>
            </form>
          ) : null}
        </section>
      </div>

      <div className="quest-work-grid">
        <section className="quest-form quest-work-section" aria-label="Teams">
          <div className="quest-section-head">
            <h2>Teams</h2>
            <p className="muted">Teams are formed manually by quest participants.</p>
          </div>

          {detail.invitations.length > 0 ? (
            <div className="card quest-form" aria-label="Team invitations">
              <h3>Team invitations</h3>
              <ul>
                {detail.invitations.map((invite) => (
                  <li key={invite.id} className="action-bar">
                    <span>{invite.teamName}</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy}
                      onClick={() => void respondInvitation(invite.id, "accept")}
                    >
                      Accept invite
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => void respondInvitation(invite.id, "decline")}
                    >
                      Decline invite
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {detail.viewerJoined && detail.format !== "individual" && detail.isJoinable ? (
            <form
              className="card quest-form"
              aria-label="Create team"
              onSubmit={(event) => void createTeam(event)}
            >
              <h3>Create a team</h3>
              <div className="quest-form-grid">
                <label>
                  Team name
                  <input name="name" required minLength={2} maxLength={80} disabled={busy} />
                </label>
                <label>
                  Capacity (optional)
                  <input name="capacity" type="number" min={1} max={100} disabled={busy} />
                </label>
                <label>
                  Skills sought (comma separated)
                  <input name="skillsSought" disabled={busy} />
                </label>
              </div>
              <label>
                Purpose (optional)
                <textarea name="purpose" maxLength={500} rows={2} disabled={busy} />
              </label>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                Create team
              </button>
            </form>
          ) : null}

          {detail.teams.length === 0 ? (
            <div className="card empty-card">
              <h3>No teams yet</h3>
              <p>Join the quest, then create a team or join an existing one.</p>
            </div>
          ) : (
            <div className="quest-grid">
              {detail.teams.map((team) => {
                const isLeader = team.leaderId === viewerId;
                const otherMembers = team.members.filter(
                  (member) => member.userId !== team.leaderId,
                );
                const inviteCandidates = detail.participants.filter(
                  (participant) =>
                    !team.members.some((member) => member.userId === participant.userId),
                );
                return (
                  <article className="card quest-card" key={team.id}>
                    <h3>{team.name}</h3>
                    <p className="muted">
                      Leader: {team.leaderName ?? "Member"} · {team.memberCount}
                      {team.capacity ? ` / ${team.capacity}` : ""} members
                    </p>
                    {team.purpose ? <p>{team.purpose}</p> : null}
                    {team.skillsSought.length > 0 ? (
                      <p className="muted">Skills sought: {team.skillsSought.join(", ")}</p>
                    ) : null}
                    <ul className="quest-member-list" aria-label="Team members">
                      {team.members.map((member) => (
                        <li key={member.userId}>
                          {member.displayName ?? member.username ?? "Member"}
                          {member.role === "leader" ? " (leader)" : ""}
                        </li>
                      ))}
                    </ul>
                    <div className="action-bar">
                      {detail.viewerJoined &&
                      !team.viewerMember &&
                      team.capacity !== team.memberCount ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => void teamAction(team.id, "join")}
                        >
                          Join team
                        </button>
                      ) : null}
                      {team.viewerMember && !isLeader ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={busy}
                          onClick={() => void teamAction(team.id, "leave")}
                        >
                          Leave team
                        </button>
                      ) : null}
                    </div>
                    {isLeader && otherMembers.length > 0 ? (
                      <form
                        className="quest-inline-form"
                        aria-label="Transfer team leadership"
                        onSubmit={(event) => void transferLeadership(event, team.id)}
                      >
                        <label>
                          Transfer leadership to
                          <select name="toUserId" required disabled={busy}>
                            <option value="">Pick a member</option>
                            {otherMembers.map((member) => (
                              <option key={member.userId} value={member.userId}>
                                {member.displayName ?? member.username ?? "Member"}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>
                          Transfer leadership
                        </button>
                      </form>
                    ) : null}
                    {isLeader && inviteCandidates.length > 0 ? (
                      <form
                        className="quest-inline-form"
                        aria-label="Invite to team"
                        onSubmit={(event) => void inviteMember(event, team.id)}
                      >
                        <label>
                          Invite a participant
                          <select name="inviteeId" required disabled={busy}>
                            <option value="">Pick a participant</option>
                            {inviteCandidates.map((participant) => (
                              <option key={participant.userId} value={participant.userId}>
                                {participant.displayName ?? participant.username ?? "Participant"}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>
                          Invite to team
                        </button>
                      </form>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="quest-form quest-work-section" aria-label="Submissions">
          <div className="quest-section-head">
            <h2>Submissions</h2>
            <p className="muted">
              Submit structured evidence. Reviews and votes are checked on the server.
            </p>
          </div>

          {detail.viewerJoined && detail.isSubmitOpen ? (
            <form
              className="card quest-form"
              aria-label="Submit evidence"
              onSubmit={(event) => void submitEvidence(event)}
            >
              <h3>Submit evidence</h3>
              <label>
                Evidence title
                <input name="title" required minLength={3} maxLength={120} disabled={busy} />
              </label>
              <label>
                Summary
                <textarea name="textContent" maxLength={10000} rows={4} disabled={busy} />
              </label>
              <label>
                Project link (https)
                <input name="projectUrl" type="url" placeholder="https://" disabled={busy} />
              </label>
              <label>
                Evidence links, one per line
                <textarea name="evidence" rows={3} disabled={busy} />
              </label>
              <label>
                My declared contribution
                <textarea name="contribution" maxLength={2000} rows={2} disabled={busy} />
              </label>
              {viewerTeamIds.size > 0 ? (
                <label>
                  Submit for team (optional)
                  <select name="teamId" defaultValue="" disabled={busy}>
                    <option value="">Individual submission</option>
                    {detail.teams
                      .filter((team) => viewerTeamIds.has(team.id))
                      .map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.name}
                        </option>
                      ))}
                  </select>
                </label>
              ) : null}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Submit evidence
              </button>
            </form>
          ) : null}

          {detail.submissions.length === 0 ? (
            <div className="card empty-card">
              <h3>No submissions visible</h3>
              <p>
                {detail.status === "draft" || detail.status === "scheduled"
                  ? "Publish and open the quest to accept evidence."
                  : "Join the quest (or be a Zone leader) to see submissions."}
              </p>
            </div>
          ) : (
            <div className="quest-submission-list">
              {detail.submissions.map((submission) => (
                <article className="card quest-card" key={submission.id}>
                  <div className="quest-card-head">
                    <span className="quest-status">{submission.status.replaceAll("_", " ")}</span>
                    <span className="muted">
                      {submission.authorName}
                      {submission.authorUsername ? ` (@${submission.authorUsername})` : ""}
                    </span>
                  </div>
                  <h3>{submission.title}</h3>
                  {submission.textContent ? <p>{submission.textContent}</p> : null}
                  {submission.projectUrl ? (
                    <a
                      href={submission.projectUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      {submission.projectUrl}
                    </a>
                  ) : null}
                  {submission.evidence.length > 0 ? (
                    <ul>
                      {submission.evidence.map((item, index) => (
                        <li key={`${submission.id}-${index}`}>{item}</li>
                      ))}
                    </ul>
                  ) : null}
                  {submission.attachments.length > 0 ? (
                    <div className="evidence-gallery">
                      {submission.attachments.map((asset) => (
                        <a
                          key={asset.assetId}
                          href={asset.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={asset.url}
                            alt={`Evidence image for ${submission.title}`}
                            loading="lazy"
                          />
                        </a>
                      ))}
                    </div>
                  ) : null}
                  {uploadsEnabled &&
                  submission.isOwn &&
                  ["submitted", "needs_changes", "draft"].includes(submission.status) ? (
                    <EvidenceUpload
                      purpose="submission_evidence"
                      parentId={submission.id}
                      label="Add evidence photo"
                      maxMb={8}
                    />
                  ) : null}
                  {submission.contribution ? (
                    <p className="muted">Declared contribution: {submission.contribution}</p>
                  ) : null}
                  {submission.latestReviewReason ? (
                    <p className="muted">Reviewer note: {submission.latestReviewReason}</p>
                  ) : null}
                  <div className="quest-meta">
                    {submission.voteCount !== null ? (
                      <span>{submission.voteCount} votes</span>
                    ) : (
                      <span>Vote totals hidden until voting closes</span>
                    )}
                    {submission.viewerVoted ? <span>Your vote</span> : null}
                    {submission.submittedAt ? (
                      <span>Submitted {formatUtcDateTime(submission.submittedAt)}</span>
                    ) : null}
                  </div>
                  <div className="action-bar">
                    {detail.isVotingOpen &&
                    detail.viewerJoined &&
                    !submission.isOwn &&
                    submission.status === "approved" ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => void vote(submission.id)}
                      >
                        Vote for this submission
                      </button>
                    ) : null}
                    {submission.isOwn &&
                    ["submitted", "needs_changes", "draft"].includes(submission.status) ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => void withdrawSubmission(submission.id)}
                      >
                        Withdraw submission
                      </button>
                    ) : null}
                  </div>
                  {detail.viewerCanManage && !submission.isOwn ? (
                    <form
                      className="quest-inline-form"
                      aria-label="Review submission"
                      onSubmit={(event) => void reviewSubmission(event, submission.id)}
                    >
                      <label>
                        Decision
                        <select name="decision" required disabled={busy} defaultValue="approved">
                          {Object.entries(REVIEW_DECISION_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Reason
                        <input name="reason" maxLength={500} disabled={busy} />
                      </label>
                      <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>
                        Submit review
                      </button>
                    </form>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {detail.result ? (
        <section className="card quest-form" aria-label="Results">
          <h2>Results</h2>
          <p>{detail.result.explanation}</p>
          <ol className="quest-ranking">
            {detail.result.ranking.map((entry) => (
              <li key={`${entry.rank}-${entry.submissionId}`}>
                <strong>#{entry.rank}</strong> {entry.title} — {entry.voteCount} votes
              </li>
            ))}
          </ol>
          <p className="muted">
            Reward allocation: {JSON.stringify(detail.result.rewardAllocation)}
          </p>
          {detail.result.adjustments.length > 0 ? (
            <div>
              <h3>Adjustment history</h3>
              <ul>
                {detail.result.adjustments.map((entry) => (
                  <li key={entry.id}>
                    {entry.actorName ?? entry.actorUsername ?? "Admin"}: {entry.reason}
                    <span className="muted"> ({formatUtcDateTime(entry.createdAt)})</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {detail.viewerIsAdmin ? (
            <form
              className="quest-form"
              aria-label="Adjust result"
              onSubmit={(event) => void adjustResult(event)}
            >
              <h3>Adjust result</h3>
              <label>
                Adjustment reason
                <textarea name="reason" required minLength={3} maxLength={500} rows={2} />
              </label>
              <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>
                Save adjustment
              </button>
            </form>
          ) : null}
          {detail.viewerXp.length > 0 ? (
            <div>
              <h3>Your XP from this quest</h3>
              <ul>
                {detail.viewerXp.map((entry) => (
                  <li key={entry.id}>
                    +{entry.amount} XP — {entry.reason} (source: {entry.sourceType})
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {detail.viewerBadges.length > 0 ? (
            <div>
              <h3>Your badges</h3>
              <ul>
                {detail.viewerBadges.map((badge) => (
                  <li key={`${badge.key}-${badge.awardedAt}`}>
                    {badge.name}: {badge.description}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {detail.viewerPortfolio.length > 0 ? (
            <div>
              <h3>Your portfolio entries</h3>
              <ul>
                {detail.viewerPortfolio.map((entry) => (
                  <li key={entry.id}>
                    {entry.title} — {entry.individualContribution}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
