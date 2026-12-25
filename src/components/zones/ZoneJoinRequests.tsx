"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserCheck, UserX } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiRequest } from "@/lib/client-api";
import { formatUtcDate } from "@/lib/time";
import type { ZoneJoinRequestView } from "@/modules/zones/types";

interface ZoneJoinRequestsProps {
  zoneSlug: string;
  requests: ZoneJoinRequestView[];
}

export function ZoneJoinRequests({ zoneSlug, requests }: ZoneJoinRequestsProps) {
  const router = useRouter();
  const [items, setItems] = useState(requests);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function decide(request: ZoneJoinRequestView, decision: "approve" | "decline") {
    setBusyId(request.id);
    setError(null);
    setNotice(null);
    const result = await apiRequest(`/api/v1/zones/${zoneSlug}/join-requests/${request.id}`, {
      method: "PATCH",
      body: { decision },
    });
    setBusyId(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setItems((current) => current.filter((item) => item.id !== request.id));
    setNotice(
      decision === "approve"
        ? `${request.displayName} was approved and is now a member.`
        : `${request.displayName}'s request was declined.`,
    );
    router.refresh();
  }

  return (
    <Card>
      <div className="detail-section" id="join-requests">
        <div className="section-title-row">
          <h2>Join requests</h2>
          <Badge tone={items.length > 0 ? "sun" : "lilac"}>{items.length} pending</Badge>
        </div>
        <p className="field-hint" style={{ margin: 0 }}>
          People asking to join this Zone appear here. Approve or decline each request below.
        </p>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="field-success" role="status">
            {notice}
          </p>
        ) : null}
        {items.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No pending join requests.
          </p>
        ) : (
          <ul className="person-list">
            {items.map((request) => (
              <li key={request.id} className="person-row" style={{ flexWrap: "wrap" }}>
                <Avatar src={request.image} name={request.displayName} size="sm" />
                <div className="person-row-text" style={{ flex: 1 }}>
                  <Link href={`/u/${request.username}`}>{request.displayName}</Link>
                  <small>
                    @{request.username} · asked {formatUtcDate(request.createdAt)}
                  </small>
                  {request.message ? <small>Message: “{request.message}”</small> : null}
                </div>
                <div className="action-bar">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={busyId !== null}
                    onClick={() => void decide(request, "approve")}
                  >
                    <UserCheck size={15} aria-hidden="true" />
                    {busyId === request.id ? "Saving…" : "Approve"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busyId !== null}
                    onClick={() => void decide(request, "decline")}
                  >
                    <UserX size={15} aria-hidden="true" />
                    Decline
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
