"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, FileText, MapPin, Shield, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client-api";
import type { PublicDataRequest } from "@/modules/rights/policy";

const STATUS_LABELS: Record<PublicDataRequest["status"], string> = {
  pending_confirmation: "Awaiting confirmation",
  scheduled: "Scheduled",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

const TYPE_LABELS: Record<PublicDataRequest["requestType"], string> = {
  export: "Data export",
  deletion: "Account deletion",
};

const LEGAL_LINKS = [
  { href: "/terms", label: "Terms of service" },
  { href: "/privacy", label: "Privacy notice" },
  { href: "/guidelines", label: "Community guidelines" },
  { href: "/safety", label: "Safety policy" },
  { href: "/reporting", label: "Reporting policy" },
  { href: "/retention", label: "Retention policy" },
  { href: "/contact", label: "Contact and grievances" },
];

type BadgeTone = "pink" | "sun" | "coral" | "ink" | "lilac" | "brand" | "success" | "danger";

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function statusTone(status: PublicDataRequest["status"]): BadgeTone {
  if (status === "completed") return "success";
  if (status === "failed") return "danger";
  if (status === "scheduled" || status === "processing") return "coral";
  if (status === "pending_confirmation") return "sun";
  return "lilac";
}

function downloadJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function isOpenDeletion(request: PublicDataRequest): boolean {
  return (
    request.requestType === "deletion" &&
    (request.status === "pending_confirmation" ||
      request.status === "scheduled" ||
      request.status === "processing")
  );
}

export function RightsPanel({ initialRequests }: { initialRequests: PublicDataRequest[] }) {
  const router = useRouter();
  const [requests, setRequests] = useState(initialRequests);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteChecked, setDeleteChecked] = useState(false);
  const [pendingToken, setPendingToken] = useState<{ requestId: string; token: string } | null>(
    null,
  );

  const openDeletion = requests.find(isOpenDeletion) ?? null;
  const latestExport = requests.find(
    (request) => request.requestType === "export" && request.status === "completed",
  );
  const activeToken =
    pendingToken && openDeletion && pendingToken.requestId === openDeletion.id
      ? pendingToken
      : null;

  function upsertRequest(request: PublicDataRequest) {
    setRequests((current) => [request, ...current.filter((item) => item.id !== request.id)]);
  }

  async function generateExport() {
    setBusy("export");
    setError(null);
    setNotice(null);
    const result = await apiRequest<{ request: PublicDataRequest; document: unknown }>(
      "/api/v1/me/export",
      { method: "POST", body: {} },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    upsertRequest(result.data.request);
    downloadJson(
      result.data.document,
      `zonbify-export-${new Date().toISOString().slice(0, 10)}.json`,
    );
    setNotice("Your export is ready and has been downloaded as a JSON file.");
    router.refresh();
  }

  async function downloadLatestExport() {
    setBusy("latest-export");
    setError(null);
    setNotice(null);
    const result = await apiRequest<{ request: PublicDataRequest; document: unknown }>(
      "/api/v1/me/export",
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    downloadJson(
      result.data.document,
      `zonbify-export-${new Date().toISOString().slice(0, 10)}.json`,
    );
    setNotice("Latest export downloaded.");
  }

  async function requestDeletion() {
    if (!deleteChecked) return;
    setBusy("delete-request");
    setError(null);
    setNotice(null);
    const result = await apiRequest<{ request: PublicDataRequest; confirmationToken: string }>(
      "/api/v1/me/deletion",
      { method: "POST", body: { confirm: true } },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    upsertRequest(result.data.request);
    setPendingToken({
      requestId: result.data.request.id,
      token: result.data.confirmationToken,
    });
    setDeleteChecked(false);
    setNotice(
      "Deletion request created. Confirm it below to schedule deletion after the 7-day cooling period.",
    );
    router.refresh();
  }

  async function confirmDeletion() {
    if (!openDeletion || !activeToken) return;
    setBusy("delete-confirm");
    setError(null);
    setNotice(null);
    const result = await apiRequest<{ request: PublicDataRequest }>("/api/v1/me/deletion/confirm", {
      method: "POST",
      body: { requestId: openDeletion.id, token: activeToken.token },
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    upsertRequest(result.data.request);
    setPendingToken(null);
    setNotice(
      `Deletion scheduled for ${formatDate(result.data.request.scheduledFor)}. You can cancel until processing starts.`,
    );
    router.refresh();
  }

  async function cancelDeletion() {
    setBusy("delete-cancel");
    setError(null);
    setNotice(null);
    const result = await apiRequest<{ request: PublicDataRequest }>("/api/v1/me/deletion/cancel", {
      method: "POST",
      body: {},
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    upsertRequest(result.data.request);
    setPendingToken(null);
    setNotice("Deletion request cancelled. Your account remains active.");
    router.refresh();
  }

  async function resetLocation() {
    setBusy("location-reset");
    setError(null);
    setNotice(null);
    const result = await apiRequest<{ savedPlacesRemoved: number }>("/api/v1/me/location/reset", {
      method: "POST",
      body: {},
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice(
      `Location discovery disabled and coarse location cleared${
        result.data.savedPlacesRemoved > 0
          ? `; ${result.data.savedPlacesRemoved} saved place(s) removed`
          : ""
      }.`,
    );
    router.refresh();
  }

  return (
    <div className="rights-panel">
      <div className="card-header">
        <h2 className="card-title">Rights and account data</h2>
        <p className="card-desc">
          Export your data, request account deletion, reset location discovery and read the pilot
          policies that apply to Zonbify.
        </p>
      </div>

      {notice ? (
        <div className="form-status form-status-success" role="status">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="form-status form-status-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="rights-grid">
        <section className="rights-section" aria-labelledby="rights-export-title">
          <div className="rights-section-head">
            <span className="rights-icon" aria-hidden="true">
              <Download size={18} />
            </span>
            <div>
              <h3 id="rights-export-title">Export your data</h3>
              <p className="field-hint">
                Machine-readable JSON with your profile, interests and skills, privacy settings,
                Zones you own or belong to, authored content, quests, votes, XP, badges, portfolio,
                game participation and data request history. Other members&apos; private data,
                reporter identities and secrets are excluded.
              </p>
            </div>
          </div>
          <div className="action-bar">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void generateExport()}
              disabled={busy !== null}
            >
              {busy === "export" ? "Preparing export…" : "Download my data"}
            </Button>
            {latestExport ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void downloadLatestExport()}
                disabled={busy !== null}
              >
                {busy === "latest-export" ? "Loading…" : "Download latest export"}
              </Button>
            ) : null}
          </div>
          <p className="field-hint">
            {latestExport
              ? `Latest export: ${formatDate(latestExport.completedAt ?? latestExport.createdAt)}. `
              : ""}
            Exports are limited to 3 per day, with up to 5,000 rows per section.
          </p>
        </section>

        <section className="rights-section" aria-labelledby="rights-delete-title">
          <div className="rights-section-head">
            <span className="rights-icon rights-icon-danger" aria-hidden="true">
              <Trash2 size={18} />
            </span>
            <div>
              <h3 id="rights-delete-title">Delete your account</h3>
              <p className="field-hint">
                Deletion is a two-step workflow with a 7-day cooling period. Profile details,
                sessions, interests, skills, location preferences, saved places, notifications,
                blocks, mutes, game data and portfolio items are removed. Community content you
                authored stays attributed to an anonymized account. Safety and moderation records
                and audit logs are retained for legal and safety reasons.
              </p>
            </div>
          </div>

          {openDeletion ? (
            <div className="rights-deletion-status">
              <div className="inline-flex items-center gap-2">
                <Badge tone={statusTone(openDeletion.status)}>
                  {STATUS_LABELS[openDeletion.status]}
                </Badge>
                <span className="muted">Requested {formatDate(openDeletion.createdAt)}</span>
              </div>
              {openDeletion.status === "pending_confirmation" ? (
                <p className="field-hint">
                  Confirm this request to schedule deletion after the 7-day cooling period.
                </p>
              ) : null}
              {openDeletion.status === "scheduled" ? (
                <p className="field-hint">
                  Deletion is scheduled for <strong>{formatDate(openDeletion.scheduledFor)}</strong>
                  . You can cancel until processing starts.
                </p>
              ) : null}
              {openDeletion.status === "processing" ? (
                <p className="field-hint">
                  Deletion is being processed and can no longer be cancelled.
                </p>
              ) : null}

              {activeToken && openDeletion.status === "pending_confirmation" ? (
                <div className="rights-token">
                  <p className="field-hint">
                    Confirmation token (shown once; only a hash is stored):
                  </p>
                  <code className="rights-token-code">{activeToken.token}</code>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => void confirmDeletion()}
                    disabled={busy !== null}
                  >
                    {busy === "delete-confirm" ? "Confirming…" : "Confirm deletion request"}
                  </Button>
                </div>
              ) : null}

              {openDeletion.status === "pending_confirmation" && !activeToken ? (
                <p className="field-hint">
                  This request was started earlier and its confirmation token is no longer shown.
                  Cancel it and start again if you need a new token.
                </p>
              ) : null}

              {openDeletion.status !== "processing" ? (
                <div className="action-bar">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void cancelDeletion()}
                    disabled={busy !== null}
                  >
                    {busy === "delete-cancel" ? "Cancelling…" : "Cancel deletion request"}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="stack">
              <div className="checkbox-row">
                <input
                  id="rights-delete-confirm"
                  type="checkbox"
                  checked={deleteChecked}
                  onChange={(event) => setDeleteChecked(event.target.checked)}
                />
                <label htmlFor="rights-delete-confirm">
                  I understand that requesting deletion starts a two-step confirmation and a 7-day
                  cooling period before processing.
                  <span className="field-hint">You can cancel before processing starts.</span>
                </label>
              </div>
              <div>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => void requestDeletion()}
                  disabled={busy !== null || !deleteChecked}
                >
                  {busy === "delete-request" ? "Requesting…" : "Request account deletion"}
                </Button>
              </div>
            </div>
          )}
        </section>

        <section className="rights-section" aria-labelledby="rights-location-title">
          <div className="rights-section-head">
            <span className="rights-icon" aria-hidden="true">
              <MapPin size={18} />
            </span>
            <div>
              <h3 id="rights-location-title">Reset location and discovery</h3>
              <p className="field-hint">
                Turns off location-based discovery and the optional people layer, clears your coarse
                area and coordinates, and removes saved places. Your profile city label and Zone or
                activity locations are unchanged.
              </p>
            </div>
          </div>
          <div className="action-bar">
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => void resetLocation()}
              disabled={busy !== null}
            >
              {busy === "location-reset" ? "Resetting…" : "Disable discovery and clear location"}
            </Button>
          </div>
        </section>

        <section className="rights-section" aria-labelledby="rights-policies-title">
          <div className="rights-section-head">
            <span className="rights-icon" aria-hidden="true">
              <Shield size={18} />
            </span>
            <div>
              <h3 id="rights-policies-title">Pilot policies</h3>
              <p className="field-hint">
                18+ pilot. These pages explain the rules, safety guidance, reporting, retention and
                how to reach us.
              </p>
            </div>
          </div>
          <ul className="rights-policy-links">
            {LEGAL_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-link">
                  <FileText size={14} aria-hidden="true" />
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {requests.length > 0 ? (
        <section className="rights-history" aria-labelledby="rights-history-title">
          <h3 id="rights-history-title">Request history</h3>
          <ul className="rights-history-list">
            {requests.slice(0, 8).map((request) => (
              <li key={request.id}>
                <span className="inline-flex items-center gap-2">
                  <Badge tone={statusTone(request.status)}>{STATUS_LABELS[request.status]}</Badge>
                  <span>
                    {TYPE_LABELS[request.requestType]} · {formatDate(request.createdAt)}
                  </span>
                </span>
                {request.completedAt ? (
                  <span className="muted">Completed {formatDate(request.completedAt)}</span>
                ) : request.scheduledFor ? (
                  <span className="muted">Scheduled {formatDate(request.scheduledFor)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
