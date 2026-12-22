"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, Trash2, UserPlus } from "lucide-react";
import { ZoneForm } from "@/components/zones/ZoneForm";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { apiRequest } from "@/lib/client-api";
import { formatUtcDate } from "@/lib/time";
import {
  ZONE_JOIN_POLICY_LABELS,
  ZONE_ROLE_LABELS,
  type InvitableZoneRole,
  type ZoneRole,
} from "@/modules/zones/policy";
import type { CreatedInviteView, ZoneManagementData } from "@/modules/zones/types";

interface ZoneManageProps {
  zone: ZoneManagementData;
  viewerId: string;
}

const INVITE_STATUS_LABELS: Record<string, string> = {
  active: "Active",
  expired: "Expired",
  revoked: "Revoked",
  accepted: "Accepted",
  declined: "Declined",
};

export function ZoneManage({ zone, viewerId }: ZoneManageProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<CreatedInviteView | null>(null);
  const [inviteRole, setInviteRole] = useState<InvitableZoneRole>(
    zone.invitableRoles[0] ?? "member",
  );
  const [inviteDays, setInviteDays] = useState("7");
  const [permissions, setPermissions] = useState(zone.memberPermissions);
  const [transferTo, setTransferTo] = useState("");
  const [transferConfirm, setTransferConfirm] = useState("");
  const [archiveConfirm, setArchiveConfirm] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [roleDrafts, setRoleDrafts] = useState<Record<string, ZoneRole>>({});

  const removableMemberIds = new Set(
    zone.members
      .filter((member) => member.userId !== viewerId)
      .filter((member) => {
        if (zone.viewerRole === "owner") return member.role !== "owner";
        if (zone.viewerRole === "leader") return member.role === "member";
        return false;
      })
      .map((member) => member.userId),
  );

  const transferCandidates = zone.members.filter(
    (member) => member.userId !== viewerId && member.role !== "owner",
  );

  async function run(
    key: string,
    task: () => Promise<{ ok: boolean; message?: string }>,
    success: string,
  ) {
    setBusy(key);
    setError(null);
    setNotice(null);
    const result = await task();
    setBusy(null);
    if (!result.ok) {
      setError(result.message ?? "Something went wrong. Try again.");
      return false;
    }
    setNotice(success);
    router.refresh();
    return true;
  }

  async function decideRequest(requestId: string, decision: "approve" | "decline") {
    await run(
      `request-${requestId}`,
      async () => {
        const result = await apiRequest(`/api/v1/zones/${zone.slug}/join-requests/${requestId}`, {
          method: "PATCH",
          body: { decision },
        });
        return result.ok ? { ok: true } : { ok: false, message: result.message };
      },
      decision === "approve"
        ? "Request approved. The person is now a member."
        : "Request declined.",
    );
  }

  async function createInvite() {
    setBusy("invite-create");
    setError(null);
    setNotice(null);
    setCreatedInvite(null);
    const result = await apiRequest<CreatedInviteView>(`/api/v1/zones/${zone.slug}/invites`, {
      method: "POST",
      body: { role: inviteRole, expiresInDays: Number(inviteDays) },
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setCreatedInvite(result.data);
    setNotice("Invite link created. Share it only with the person you want to invite.");
    router.refresh();
  }

  async function revokeInvite(inviteId: string) {
    await run(
      `invite-revoke-${inviteId}`,
      async () => {
        const result = await apiRequest(`/api/v1/zones/${zone.slug}/invites/${inviteId}`, {
          method: "DELETE",
        });
        return result.ok ? { ok: true } : { ok: false, message: result.message };
      },
      "Invite link revoked.",
    );
  }

  async function savePermissions() {
    await run(
      "permissions",
      async () => {
        const result = await apiRequest(`/api/v1/zones/${zone.slug}/member-permissions`, {
          method: "PATCH",
          body: permissions,
        });
        return result.ok ? { ok: true } : { ok: false, message: result.message };
      },
      "Member permissions saved.",
    );
  }

  async function changeRole(userId: string, role: ZoneRole) {
    const result = await run(
      `role-${userId}`,
      async () => {
        const response = await apiRequest(`/api/v1/zones/${zone.slug}/members/${userId}`, {
          method: "PATCH",
          body: { role },
        });
        return response.ok ? { ok: true } : { ok: false, message: response.message };
      },
      "Member role updated.",
    );
    if (result) {
      setRoleDrafts((current) => {
        const next = { ...current };
        delete next[userId];
        return next;
      });
    }
  }

  async function removeMember(userId: string, name: string) {
    if (!window.confirm(`Remove ${name} from ${zone.name}?`)) return;
    await run(
      `remove-${userId}`,
      async () => {
        const result = await apiRequest(`/api/v1/zones/${zone.slug}/members/${userId}`, {
          method: "DELETE",
        });
        return result.ok ? { ok: true } : { ok: false, message: result.message };
      },
      "Member removed.",
    );
  }

  async function transferOwnership() {
    if (!window.confirm(`Transfer ownership of ${zone.name}? You become a leader.`)) return;
    const ok = await run(
      "transfer",
      async () => {
        const result = await apiRequest(`/api/v1/zones/${zone.slug}/transfer`, {
          method: "POST",
          body: { toUserId: transferTo, confirmText: transferConfirm },
        });
        return result.ok ? { ok: true } : { ok: false, message: result.message };
      },
      "Ownership transferred.",
    );
    if (ok) {
      setTransferTo("");
      setTransferConfirm("");
    }
  }

  async function archiveZone() {
    await run(
      "archive",
      async () => {
        const result = await apiRequest(`/api/v1/zones/${zone.slug}/archive`, {
          method: "POST",
          body: { confirmText: archiveConfirm },
        });
        return result.ok ? { ok: true } : { ok: false, message: result.message };
      },
      "Zone archived.",
    );
  }

  async function restoreZone() {
    await run(
      "restore",
      async () => {
        const result = await apiRequest(`/api/v1/zones/${zone.slug}/restore`, { method: "POST" });
        return result.ok ? { ok: true } : { ok: false, message: result.message };
      },
      "Zone restored.",
    );
  }

  async function deleteZone() {
    if (!window.confirm(`Permanently delete ${zone.name}? This cannot be undone in the app.`))
      return;
    setBusy("delete");
    setError(null);
    setNotice(null);
    const result = await apiRequest(`/api/v1/zones/${zone.slug}`, {
      method: "DELETE",
      body: { confirmText: deleteConfirm },
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.push("/zones");
    router.refresh();
  }

  return (
    <div className="manage-grid">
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

      {zone.viewerCanModerate ? (
        <Card>
          <div className="card-header">
            <h2 className="card-title">Join requests</h2>
            <p className="card-desc">Approve or decline pending requests to join this Zone.</p>
          </div>
          {zone.joinRequests.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No pending join requests.
            </p>
          ) : (
            <ul className="person-list">
              {zone.joinRequests.map((request) => (
                <li key={request.id} className="person-row" style={{ flexWrap: "wrap" }}>
                  <Avatar src={request.image} name={request.displayName} size="sm" />
                  <div className="person-row-text" style={{ flex: 1 }}>
                    <Link href={`/u/${request.username}`}>{request.displayName}</Link>
                    <small>
                      @{request.username} · asked {formatUtcDate(request.createdAt)}
                    </small>
                    {request.message ? <small>“{request.message}”</small> : null}
                  </div>
                  <div className="action-bar">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void decideRequest(request.id, "approve")}
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void decideRequest(request.id, "decline")}
                    >
                      Decline
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {zone.viewerCanInvite ? (
        <Card>
          <div className="card-header">
            <h2 className="card-title">Invites</h2>
            <p className="card-desc">
              Invite links work for invite-only and private Zones. Each link can be accepted once.
            </p>
          </div>
          <div className="toolbar-row" style={{ marginBottom: 14 }}>
            <div className="field">
              <Label htmlFor="invite-role">Role</Label>
              <Select
                id="invite-role"
                value={inviteRole}
                onChange={(event) => setInviteRole(event.target.value as InvitableZoneRole)}
                disabled={busy !== null}
              >
                {zone.invitableRoles.map((role) => (
                  <option key={role} value={role}>
                    {ZONE_ROLE_LABELS[role]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="field field-narrow">
              <Label htmlFor="invite-days">Expires in</Label>
              <Select
                id="invite-days"
                value={inviteDays}
                onChange={(event) => setInviteDays(event.target.value)}
                disabled={busy !== null}
              >
                <option value="1">1 day</option>
                <option value="3">3 days</option>
                <option value="7">7 days</option>
                <option value="14">14 days</option>
              </Select>
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={() => void createInvite()}
              disabled={busy !== null}
            >
              <UserPlus size={15} aria-hidden="true" />
              {busy === "invite-create" ? "Creating…" : "Create invite link"}
            </Button>
          </div>

          {createdInvite ? (
            <div className="invite-box" style={{ marginBottom: 14 }}>
              <strong>New invite link ({ZONE_ROLE_LABELS[createdInvite.invite.role]})</strong>
              <span className="invite-url">{createdInvite.url}</span>
              <div className="action-bar">
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(createdInvite.url).then(
                      () => setNotice("Invite link copied."),
                      () => setNotice("Could not copy automatically. Select and copy the link."),
                    );
                  }}
                >
                  <Copy size={14} aria-hidden="true" />
                  Copy link
                </Button>
                <Link
                  href={`/zones/invite/${createdInvite.token}`}
                  className="text-link"
                  style={{ fontWeight: 700 }}
                >
                  Open invite page
                </Link>
              </div>
              <p className="field-hint" style={{ margin: 0 }}>
                Share this link privately. Anyone with it can join as{" "}
                {ZONE_ROLE_LABELS[createdInvite.invite.role]} until it expires.
              </p>
            </div>
          ) : null}

          {zone.invites.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No invites created yet.
            </p>
          ) : (
            <ul className="safety-list">
              {zone.invites.map((invite) => (
                <li key={invite.id}>
                  <span>
                    <Badge tone={invite.status === "active" ? "success" : "ink"}>
                      {INVITE_STATUS_LABELS[invite.status] ?? invite.status}
                    </Badge>{" "}
                    <strong>{ZONE_ROLE_LABELS[invite.role]}</strong>{" "}
                    <small className="muted">
                      · created by {invite.createdByDisplayName} · expires{" "}
                      {formatUtcDate(invite.expiresAt)}
                    </small>
                  </span>
                  {invite.status === "active" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void revokeInvite(invite.id)}
                      disabled={busy !== null}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      <Card>
        <div className="card-header">
          <h2 className="card-title">Members</h2>
          <p className="card-desc">
            {zone.viewerCanManageRoles
              ? "As owner you can appoint leaders, moderators and members."
              : "You can remove members your role is allowed to remove."}
          </p>
        </div>
        <ul className="person-list">
          {zone.members.map((member) => {
            const draftRole = roleDrafts[member.userId] ?? member.role;
            return (
              <li key={member.userId} className="person-row" style={{ flexWrap: "wrap" }}>
                <Avatar src={member.image} name={member.displayName} size="sm" />
                <div className="person-row-text" style={{ flex: 1 }}>
                  <Link href={`/u/${member.username}`}>{member.displayName}</Link>
                  <small>
                    @{member.username} · joined {formatUtcDate(member.joinedAt)}
                  </small>
                </div>
                <div className="action-bar">
                  {zone.viewerCanManageRoles && member.role !== "owner" ? (
                    <>
                      <label className="sr-only" htmlFor={`role-${member.userId}`}>
                        Role for {member.displayName}
                      </label>
                      <Select
                        id={`role-${member.userId}`}
                        value={draftRole}
                        style={{ minHeight: 36, padding: "6px 12px", width: "auto" }}
                        onChange={(event) =>
                          setRoleDrafts((current) => ({
                            ...current,
                            [member.userId]: event.target.value as ZoneRole,
                          }))
                        }
                        disabled={busy !== null}
                      >
                        {zone.assignableRoles.map((role) => (
                          <option key={role} value={role}>
                            {ZONE_ROLE_LABELS[role]}
                          </option>
                        ))}
                      </Select>
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        disabled={busy !== null || draftRole === member.role}
                        onClick={() => void changeRole(member.userId, draftRole)}
                      >
                        Save role
                      </Button>
                    </>
                  ) : (
                    <Badge tone={member.role === "owner" ? "brand" : "lilac"}>
                      {ZONE_ROLE_LABELS[member.role]}
                    </Badge>
                  )}
                  {removableMemberIds.has(member.userId) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void removeMember(member.userId, member.displayName)}
                      aria-label={`Remove ${member.displayName}`}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Remove
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {zone.viewerCanConfigurePermissions ? (
        <Card>
          <div className="card-header">
            <h2 className="card-title">Member permissions</h2>
            <p className="card-desc">
              Owners and leaders can always create activities. These switches add the same ability
              for moderators and members.
            </p>
          </div>
          <div className="stack">
            <label className="inline-flex items-center gap-2" htmlFor="perm-activities">
              <input
                id="perm-activities"
                type="checkbox"
                checked={permissions.canCreateActivities}
                onChange={(event) =>
                  setPermissions((current) => ({
                    ...current,
                    canCreateActivities: event.target.checked,
                  }))
                }
                disabled={busy !== null}
              />
              <span>Members can create activities in this Zone</span>
            </label>
            <label className="inline-flex items-center gap-2" htmlFor="perm-invites">
              <input
                id="perm-invites"
                type="checkbox"
                checked={permissions.canInviteMembers}
                onChange={(event) =>
                  setPermissions((current) => ({
                    ...current,
                    canInviteMembers: event.target.checked,
                  }))
                }
                disabled={busy !== null}
              />
              <span>Members can create invite links for new members</span>
            </label>
            <div>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => void savePermissions()}
                disabled={
                  busy !== null ||
                  (permissions.canCreateActivities === zone.memberPermissions.canCreateActivities &&
                    permissions.canInviteMembers === zone.memberPermissions.canInviteMembers)
                }
              >
                {busy === "permissions" ? "Saving…" : "Save permissions"}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {zone.viewerCanEdit ? (
        <Card>
          <div className="card-header">
            <h2 className="card-title">Edit Zone details</h2>
            <p className="card-desc">
              Current join policy: {ZONE_JOIN_POLICY_LABELS[zone.joinPolicy]}. Changes are
              re-checked on the server.
            </p>
          </div>
          <ZoneForm initial={zone} />
        </Card>
      ) : null}

      {zone.viewerCanTransfer ? (
        <Card>
          <div className="card-header">
            <h2 className="card-title">Transfer ownership</h2>
            <p className="card-desc">
              Choose another member and type the Zone name to confirm. You become a leader
              afterwards.
            </p>
          </div>
          <div className="form-grid" style={{ maxWidth: 520 }}>
            <div className="field">
              <Label htmlFor="transfer-to">New owner</Label>
              <Select
                id="transfer-to"
                value={transferTo}
                onChange={(event) => setTransferTo(event.target.value)}
                disabled={busy !== null}
              >
                <option value="">Pick a member</option>
                {transferCandidates.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.displayName} (@{member.username}) · {ZONE_ROLE_LABELS[member.role]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="field">
              <Label htmlFor="transfer-confirm">Type “{zone.name}” to confirm</Label>
              <Input
                id="transfer-confirm"
                value={transferConfirm}
                onChange={(event) => setTransferConfirm(event.target.value)}
                disabled={busy !== null}
                autoComplete="off"
              />
            </div>
            <div>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => void transferOwnership()}
                disabled={busy !== null || !transferTo || !transferConfirm.trim()}
              >
                {busy === "transfer" ? "Transferring…" : "Transfer ownership"}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {zone.viewerCanArchive ? (
        <Card className="danger-zone">
          <div className="card-header">
            <h2 className="card-title">Archive or delete</h2>
            <p className="card-desc">
              Archiving makes the Zone read-only and hides it from discovery. Deleting soft-deletes
              it and removes it from the app. Both are blocked while published upcoming activities
              exist.
            </p>
          </div>
          {zone.archived ? (
            <div className="stack">
              <p className="field-hint" style={{ margin: 0 }}>
                This Zone is archived. Restore it to accept members and activities again.
              </p>
              <div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void restoreZone()}
                  disabled={busy !== null}
                >
                  {busy === "restore" ? "Restoring…" : "Restore Zone"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="form-grid" style={{ maxWidth: 520 }}>
              <div className="field">
                <Label htmlFor="archive-confirm">Type “{zone.name}” to archive</Label>
                <Input
                  id="archive-confirm"
                  value={archiveConfirm}
                  onChange={(event) => setArchiveConfirm(event.target.value)}
                  disabled={busy !== null}
                  autoComplete="off"
                />
              </div>
              <div>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => void archiveZone()}
                  disabled={busy !== null || !archiveConfirm.trim()}
                >
                  {busy === "archive" ? "Archiving…" : "Archive Zone"}
                </Button>
              </div>
            </div>
          )}
          <hr style={{ border: 0, borderTop: "2px dashed var(--ink)", margin: "18px 0" }} />
          <div className="form-grid" style={{ maxWidth: 520 }}>
            <div className="field">
              <Label htmlFor="delete-confirm">Type “{zone.name}” to delete</Label>
              <Input
                id="delete-confirm"
                value={deleteConfirm}
                onChange={(event) => setDeleteConfirm(event.target.value)}
                disabled={busy !== null}
                autoComplete="off"
              />
            </div>
            <div>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => void deleteZone()}
                disabled={busy !== null || !deleteConfirm.trim()}
              >
                {busy === "delete" ? "Deleting…" : "Delete Zone"}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
