import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InviteResponse } from "@/components/zones/InviteResponse";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireOnboardedSession } from "@/lib/session";
import { formatUtcDateTime } from "@/lib/time";
import { ZONE_ROLE_LABELS, ZONE_VISIBILITY_LABELS } from "@/modules/zones/policy";
import * as zonesService from "@/modules/zones/service";

export const metadata: Metadata = {
  title: "Zone invite",
};

interface InvitePageProps {
  params: Promise<{ token: string }>;
}

const STATUS_COPY: Record<string, string> = {
  active: "This invite is ready to use.",
  expired: "This invite has expired. Ask the person who invited you for a new link.",
  revoked: "This invite was revoked by a Zone moderator.",
  accepted: "This invite has already been used.",
  declined: "This invite was declined.",
};

export default async function InvitePage({ params }: InvitePageProps) {
  const { token } = await params;
  const session = await requireOnboardedSession();
  const preview = await zonesService.previewInvite(session.userId, token);
  if (!preview) notFound();

  const canRespond = preview.status === "active" && !preview.alreadyMember;

  return (
    <div className="community-layout">
      <div className="page-head">
        <h1>Zone invite</h1>
        <p className="lead">{STATUS_COPY[preview.status]}</p>
      </div>

      <Card className="form-card">
        <div className="stack" style={{ gap: 14 }}>
          <div className="zone-tags">
            <Badge tone={preview.status === "active" ? "success" : "ink"}>
              {preview.status === "active" ? "Active invite" : preview.status}
            </Badge>
            <Badge tone="lilac">Role: {ZONE_ROLE_LABELS[preview.role]}</Badge>
            {preview.alreadyMember ? <Badge tone="brand">You are already a member</Badge> : null}
          </div>

          {preview.zone ? (
            <div>
              <h2 style={{ marginBottom: 4 }}>{preview.zone.name}</h2>
              <p style={{ marginTop: 0 }}>{preview.zone.purpose}</p>
              <div className="zone-tags">
                <Badge tone="pink">{preview.zone.category}</Badge>
                <Badge tone="sun">{ZONE_VISIBILITY_LABELS[preview.zone.visibility]}</Badge>
                <Badge tone="ink">{preview.zone.memberCount} members</Badge>
              </div>
            </div>
          ) : (
            <p className="muted">This Zone is no longer available.</p>
          )}

          <p className="field-hint" style={{ margin: 0 }}>
            Invited by {preview.inviterDisplayName}. Expires {formatUtcDateTime(preview.expiresAt)}.
          </p>

          {canRespond ? (
            <InviteResponse token={token} zoneSlug={null} alreadyMember={false} />
          ) : preview.alreadyMember ? (
            <div className="action-bar">
              <Link href="/zones" className="text-link" style={{ fontWeight: 700 }}>
                Go to your Zones
              </Link>
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
