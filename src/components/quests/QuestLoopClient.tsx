"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { MaterialIcon } from "@/components/layout/MaterialIcon";
import { ReportForm } from "@/components/safety/ReportForm";
import { apiRequest, type ApiResult } from "@/lib/client-api";
import { formatUtcDateTime } from "@/lib/time";
import { EvidenceUpload } from "@/components/uploads/EvidenceUpload";

export interface QuestZoneOption {
  id: string;
  name: string;
  role: string | null;
}

export interface QuestProblemComment {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface QuestProblemHistory {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  reason: string;
  actorName: string | null;
  createdAt: string;
}

export interface QuestProblemItem {
  id: string;
  zoneId: string;
  zoneName: string;
  zoneSlug: string;
  title: string;
  context: string;
  category: string;
  desiredOutcome: string;
  safetyConsiderations: string | null;
  areaLabel: string | null;
  status: string;
  statusLabel: string;
  createdAt: string;
  viewerRole: string | null;
  viewerCanManage: boolean;
  viewerSupported: boolean;
  supportCount: number;
  commentCount: number;
  comments: QuestProblemComment[];
  history: QuestProblemHistory[];
  attachments: { assetId: string; url: string }[];
}

export interface QuestItem {
  id: string;
  zoneId: string;
  zoneName: string;
  title: string;
  goal: string;
  status: string;
  statusLabel: string;
  format: string;
  mode: string;
  difficulty: string;
  questType: string;
  participantCount: number;
  submissionCount: number;
  submissionDeadline: string;
  votingDeadline: string;
  rewards: string;
  viewerJoined: boolean;
  viewerCanManage: boolean;
}

interface QuestLoopClientProps {
  zones: QuestZoneOption[];
  problems: QuestProblemItem[];
  quests: QuestItem[];
  uploadsEnabled: boolean;
  initialZoneId?: string | null;
  showQuests?: boolean;
}

const PROBLEM_STATUS_OPTIONS = [
  { value: "under_review", label: "Under review" },
  { value: "accepted", label: "Accepted" },
  { value: "duplicate", label: "Duplicate" },
  { value: "deferred", label: "Deferred" },
  { value: "declined", label: "Declined" },
];

const MANAGER_ROLES = new Set(["owner", "leader", "moderator"]);

function splitList(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toIsoOrUndefined(value: FormDataEntryValue | null): string | undefined {
  const raw = String(value ?? "").trim();
  if (!raw) return undefined;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function QuestLoopClient({
  zones,
  problems,
  quests,
  uploadsEnabled,
  initialZoneId,
  showQuests,
}: QuestLoopClientProps) {
  const router = useRouter();
  const [active, setActive] = useState<"problems" | "quests">(
    initialZoneId || showQuests ? "quests" : "problems",
  );
  const [saving, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const busy = saving || refreshing;
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  const managedZones = zones.filter((zone) => MANAGER_ROLES.has(zone.role ?? ""));
  const [selectedZone, setSelectedZone] = useState(initialZoneId);
  const draftZoneId = managedZones.find((zone) => zone.id === selectedZone)?.id ?? managedZones[0]?.id;
  const convertibleProblems = problems.filter(
    (problem) =>
      problem.zoneId === draftZoneId &&
      MANAGER_ROLES.has(problem.viewerRole ?? "") &&
      !["converted", "declined", "duplicate"].includes(problem.status),
  );

  function notify(text: string, tone: "info" | "error" = "info") {
    setMessage({ tone, text });
  }

  async function run<T>(work: () => Promise<ApiResult<T>>, successText: string) {
    setBusy(true);
    setMessage(null);
    const result = await work();
    setBusy(false);
    if (!result.ok) {
      if (result.status === 404) {
        notify("This item may have changed or you may need to join its Zone. Check the refreshed board.", "error");
        startTransition(() => router.refresh());
        return false;
      }
      notify(result.message, "error");
      return false;
    }
    notify(successText);
    startTransition(() => router.refresh());
    return true;
  }

  async function createProblem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = Object.fromEntries(form);
    const ok = await run(
      () => apiRequest("/api/v1/problems", { method: "POST", body }),
      "Problem posted to the board.",
    );
    if (ok) formElement.reset();
  }

  async function supportProblem(problemId: string) {
    await run(
      () => apiRequest(`/api/v1/problems/${problemId}/support`, { method: "POST", body: {} }),
      "Support recorded.",
    );
  }

  async function addComment(event: React.FormEvent<HTMLFormElement>, problemId: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const body = String(new FormData(formElement).get("body") ?? "");
    const ok = await run(
      () =>
        apiRequest(`/api/v1/problems/${problemId}/comments`, { method: "POST", body: { body } }),
      "Comment added.",
    );
    if (ok) formElement.reset();
  }

  async function updateProblemStatus(event: React.FormEvent<HTMLFormElement>, problemId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      status: String(form.get("status") ?? ""),
      reason: String(form.get("reason") ?? ""),
    };
    await run(
      () => apiRequest(`/api/v1/problems/${problemId}/status`, { method: "POST", body }),
      "Problem status updated.",
    );
  }

  async function createQuest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = {
      zoneId: String(form.get("zoneId") ?? ""),
      problemId: String(form.get("problemId") ?? "") || undefined,
      title: String(form.get("title") ?? ""),
      goal: String(form.get("goal") ?? ""),
      brief: String(form.get("brief") ?? ""),
      category: String(form.get("category") ?? ""),
      difficulty: String(form.get("difficulty") ?? "open"),
      format: String(form.get("format") ?? "either"),
      mode: String(form.get("mode") ?? "hybrid"),
      voteMode: String(form.get("voteMode") ?? "community"),
      questType: String(form.get("questType") ?? "Impact"),
      capacity: String(form.get("capacity") ?? "").trim() || null,
      requiredSkills: splitList(form.get("requiredSkills")),
      rules: String(form.get("rules") ?? ""),
      eligibility: String(form.get("eligibility") ?? ""),
      deliverables: String(form.get("deliverables") ?? ""),
      evidenceCriteria: String(form.get("evidenceCriteria") ?? ""),
      safetyGuidance: String(form.get("safetyGuidance") ?? ""),
      rewards: String(form.get("rewards") ?? "") || "Digital recognition",
      startAt: toIsoOrUndefined(form.get("startAt")),
      endAt: toIsoOrUndefined(form.get("endAt")),
      reviewDeadline: toIsoOrUndefined(form.get("reviewDeadline")),
      submissionDeadline: toIsoOrUndefined(form.get("submissionDeadline")),
      votingDeadline: toIsoOrUndefined(form.get("votingDeadline")),
    };
    const ok = await run(
      () => apiRequest("/api/v1/quests", { method: "POST", body }),
      "Quest draft created. Open the quest to publish it and manage the loop.",
    );
    if (ok) formElement.reset();
  }

  return (
    <div className="quest-loop">
      <div className="quest-tabs" role="tablist" aria-label="Quest views">
        <button
          type="button"
          role="tab"
          aria-selected={active === "problems"}
          onClick={() => setActive("problems")}
        >
          Problem board
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={active === "quests"}
          onClick={() => setActive("quests")}
        >
          Quests ({quests.length})
        </button>
      </div>

      {message?.tone === "error" ? (
        <FormErrorSummary title="Could not complete that action" message={message.text} />
      ) : message ? (
        <div className="form-status form-status-info" role="status">
          {message.text}
        </div>
      ) : null}

      {active === "problems" ? (
        <section aria-label="Problem board" className="quest-section">
          {zones.length > 0 ? (
            <form className="card quest-form" aria-label="Post a problem" onSubmit={createProblem}>
              <h2>Post a problem</h2>
              <p className="muted">
                Share a real local or community problem. Zone leaders can review it and turn it into
                a one-time quest.
              </p>
              <div className="quest-form-grid">
                <label>
                  Zone
                  <select name="zoneId" required disabled={busy}>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Title
                  <input name="title" required minLength={3} maxLength={120} disabled={busy} />
                </label>
                <label>
                  Category
                  <input name="category" required minLength={2} maxLength={40} disabled={busy} />
                </label>
                <label>
                  Approximate area (optional)
                  <input name="areaLabel" maxLength={80} disabled={busy} />
                </label>
              </div>
              <label>
                Context
                <textarea
                  name="context"
                  required
                  minLength={20}
                  maxLength={5000}
                  rows={4}
                  disabled={busy}
                />
              </label>
              <label>
                Desired outcome
                <textarea
                  name="desiredOutcome"
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={2}
                  disabled={busy}
                />
              </label>
              <label>
                Safety considerations (optional)
                <textarea name="safetyConsiderations" maxLength={1000} rows={2} disabled={busy} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Post problem
              </button>
            </form>
          ) : (
            <div className="card empty-card">
              <MaterialIcon name="flag" size={30} />
              <h2>Join a Zone first</h2>
              <p>Join a Zone to post problems, support ideas and take part in quests.</p>
              <Link className="text-link" href="/zones">Browse Zones</Link>
            </div>
          )}

          {problems.length === 0 ? (
            <div className="card empty-card">
              <h2>No problems yet</h2>
              <p>Post the first problem to start the quest loop.</p>
            </div>
          ) : (
            <div className="problem-grid">
              {problems.map((problem) => (
                <article className="card problem-card" key={problem.id}>
                  <div className="quest-card-head">
                    <span className="quest-status">{problem.statusLabel}</span>
                    <span className="muted">{problem.zoneName}</span>
                  </div>
                  <h2>{problem.title}</h2>
                  <p>{problem.context}</p>
                  {problem.attachments.length > 0 ? (
                    <div className="evidence-gallery">
                      {problem.attachments.map((asset) => (
                        <a
                          key={asset.assetId}
                          href={asset.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={asset.url}
                            alt={`Attachment for ${problem.title}`}
                            loading="lazy"
                          />
                        </a>
                      ))}
                    </div>
                  ) : null}
                  <dl className="quest-facts">
                    <div>
                      <dt>Desired outcome</dt>
                      <dd>{problem.desiredOutcome}</dd>
                    </div>
                    {problem.safetyConsiderations ? (
                      <div>
                        <dt>Safety</dt>
                        <dd>{problem.safetyConsiderations}</dd>
                      </div>
                    ) : null}
                    {problem.areaLabel ? (
                      <div>
                        <dt>Area</dt>
                        <dd>{problem.areaLabel}</dd>
                      </div>
                    ) : null}
                  </dl>
                  <div className="quest-meta">
                    <span>{problem.category}</span>
                    <span>{problem.supportCount} supports</span>
                    <span>{problem.commentCount} comments</span>
                    <span>Posted {formatUtcDateTime(problem.createdAt)}</span>
                  </div>

                  <div className="action-bar">
                    {problem.viewerSupported ? (
                      <span className="tag tag-success">Supported</span>
                    ) : problem.viewerRole ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => void supportProblem(problem.id)}
                      >
                        Support
                      </button>
                    ) : (
                      <Link className="text-link" href={`/zones/${problem.zoneSlug}`}>
                        Join {problem.zoneName} to support
                      </Link>
                    )}
                    <ReportForm targetType="problem" targetId={problem.id} compact />
                  </div>
                  {problem.comments.length > 0 ? (
                    <ul className="quest-comment-list" aria-label="Comments">
                      {problem.comments.map((comment) => (
                        <li key={comment.id}>
                          <strong>{comment.authorName}</strong>
                          <span className="muted"> {formatUtcDateTime(comment.createdAt)}</span>
                          <p>{comment.body}</p>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {problem.viewerRole && uploadsEnabled ? (
                    <div>
                      <EvidenceUpload
                        purpose="problem_attachment"
                        parentId={problem.id}
                        label="Attach a photo"
                      />
                      <p className="field-hint">
                        Optional. Photos appear on the problem as soon as they upload.
                        You can post a comment separately.
                      </p>
                    </div>
                  ) : null}
                  {problem.viewerRole ? (
                    <form
                      className="quest-comment-form"
                      aria-label="Add a comment"
                      onSubmit={(event) => void addComment(event, problem.id)}
                    >
                      <label>
                        Add a comment
                        <textarea name="body" required maxLength={2000} rows={2} disabled={busy} />
                      </label>
                      <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>
                        Post comment
                      </button>
                    </form>
                  ) : null}

                  {problem.viewerCanManage ? (
                    <form
                      className="quest-inline-form"
                      aria-label="Update problem status"
                      onSubmit={(event) => void updateProblemStatus(event, problem.id)}
                    >
                      <label>
                        Problem status
                        <select name="status" disabled={busy} defaultValue="under_review">
                          {PROBLEM_STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Status reason
                        <input
                          name="reason"
                          required
                          minLength={3}
                          maxLength={500}
                          disabled={busy}
                        />
                      </label>
                      <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>
                        Update status
                      </button>
                    </form>
                  ) : null}

                  {problem.history.length > 0 ? (
                    <details className="quest-history">
                      <summary>Status history ({problem.history.length})</summary>
                      <ul>
                        {problem.history.map((entry) => (
                          <li key={entry.id}>
                            {entry.fromStatus ? `${entry.fromStatus} → ` : ""}
                            {entry.toStatus}: {entry.reason}
                            {entry.actorName ? ` (${entry.actorName})` : ""}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section aria-label="Quest list" className="quest-section">
          {managedZones.length > 0 ? (
            <form className="card quest-form" aria-label="Create quest" onSubmit={createQuest}>
              <h2>Create quest</h2>
              <p className="muted">
                Create a one-time quest draft. You can link a source problem and publish it from the
                quest page.
              </p>
              <fieldset className="quest-form-grid" disabled={busy}>
                <label>
                  Zone
                  <select
                    name="zoneId"
                    required
                    value={draftZoneId}
                    onChange={(event) => setSelectedZone(event.target.value)}
                  >
                    {managedZones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Source problem (optional)
                  <select key={draftZoneId} name="problemId" defaultValue="">
                    <option value="">No linked problem</option>
                    {convertibleProblems.map((problem) => (
                      <option key={problem.id} value={problem.id}>
                        [{problem.zoneName}] {problem.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Title
                  <input name="title" required minLength={3} maxLength={120} />
                </label>
                <label>
                  Category
                  <input name="category" required minLength={2} maxLength={40} />
                </label>
                <label>
                  Difficulty
                  <select name="difficulty" defaultValue="open">
                    <option value="beginner">Beginner</option>
                    <option value="open">Open</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </label>
                <label>
                  Format
                  <select name="format" defaultValue="either">
                    <option value="either">Either (solo or team)</option>
                    <option value="individual">Individual</option>
                    <option value="team">Team</option>
                  </select>
                </label>
                <label>
                  Voting mode
                  <select name="voteMode" defaultValue="community">
                    <option value="community">Community vote</option>
                    <option value="none">Judge-only (no community vote)</option>
                    <option value="hybrid">Hybrid weighted judging</option>
                  </select>
                </label>
                <label>
                  Mode
                  <select name="mode" defaultValue="hybrid">
                    <option value="hybrid">Hybrid</option>
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                  </select>
                </label>
                <label>
                  Quest type
                  <select name="questType" defaultValue="Impact">
                    <option value="Impact">Impact</option>
                    <option value="Invent">Invent</option>
                    <option value="Explore">Explore</option>
                    <option value="Experiment">Experiment</option>
                    <option value="Mystery">Mystery</option>
                  </select>
                </label>
                <label>
                  Capacity (optional)
                  <input name="capacity" type="number" min={1} max={5000} />
                </label>
                <label>
                  Required skills (comma separated)
                  <input name="requiredSkills" placeholder="Facilitation, Writing" />
                </label>
                <label>
                  Submission deadline
                  <input name="submissionDeadline" type="datetime-local" required />
                </label>
                <label>
                  Voting deadline
                  <input name="votingDeadline" type="datetime-local" required />
                </label>
                <label>
                  Review deadline (optional)
                  <input name="reviewDeadline" type="datetime-local" />
                </label>
                <label>
                  Start (optional)
                  <input name="startAt" type="datetime-local" />
                </label>
                <label>
                  End (optional)
                  <input name="endAt" type="datetime-local" />
                </label>
              </fieldset>
              <label>
                Goal
                <textarea
                  name="goal"
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={2}
                  disabled={busy}
                />
              </label>
              <label>
                Brief
                <textarea
                  name="brief"
                  required
                  minLength={20}
                  maxLength={5000}
                  rows={3}
                  disabled={busy}
                />
              </label>
              <label>
                Rules
                <textarea
                  name="rules"
                  required
                  minLength={10}
                  maxLength={3000}
                  rows={3}
                  disabled={busy}
                />
              </label>
              <label>
                Eligibility (optional)
                <textarea name="eligibility" maxLength={1000} rows={2} disabled={busy} />
              </label>
              <label>
                Deliverables
                <textarea
                  name="deliverables"
                  required
                  minLength={10}
                  maxLength={3000}
                  rows={2}
                  disabled={busy}
                />
              </label>
              <label>
                Evidence criteria
                <textarea
                  name="evidenceCriteria"
                  required
                  minLength={10}
                  maxLength={3000}
                  rows={2}
                  disabled={busy}
                />
              </label>
              <label>
                Safety guidance
                <textarea
                  name="safetyGuidance"
                  required
                  minLength={10}
                  maxLength={3000}
                  rows={2}
                  disabled={busy}
                />
              </label>
              <label>
                Rewards
                <input
                  name="rewards"
                  defaultValue="Digital recognition"
                  maxLength={500}
                  disabled={busy}
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Create quest draft
              </button>
            </form>
          ) : (
            <p className="muted">Only Zone owners, leaders and moderators can create quests.</p>
          )}

          {quests.length === 0 ? (
            <div className="card empty-card">
              <MaterialIcon name="flag" size={30} />
              <h2>No quests yet</h2>
              <p>Post a problem, then an authorized Zone leader can convert it into a quest.</p>
            </div>
          ) : (
            <div className="quest-list">
              {quests.map((quest) => (
                <Link href={`/quests/${quest.id}`} className="quest-row" key={quest.id}>
                  <span className="quest-status">{quest.statusLabel}</span>
                  <div className="quest-row-main">
                    <h2>{quest.title}</h2>
                    <p>{quest.goal}</p>
                    <div className="quest-meta">
                      <span>{quest.questType}</span>
                      <span>{quest.format}</span>
                      <span>{quest.mode}</span>
                      <span>{quest.participantCount} joined</span>
                      <span>{quest.submissionCount} submissions</span>
                    </div>
                  </div>
                  <div className="quest-row-side">
                    <span className="muted">{quest.zoneName}</span>
                    <span className="muted">
                      Submit by {formatUtcDateTime(quest.submissionDeadline)}
                    </span>
                    <span className="muted">
                      Vote closes {formatUtcDateTime(quest.votingDeadline)}
                    </span>
                    <span className="quest-row-cta" aria-hidden="true">
                      Open quest →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
