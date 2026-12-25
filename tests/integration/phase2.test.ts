import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { AppError } from "@/lib/errors";

/**
 * Phase 2 integration tests. They run only when TEST_DATABASE_URL points at a
 * disposable Postgres database that already has the migrations applied. Every
 * row created here is scoped to a random run id and removed in afterAll.
 *
 * Run locally with env loaded, for example:
 *   node --env-file=.env node_modules/vitest/vitest.mjs run --config configs/vitest.integration.config.ts
 */

const connectionString = process.env.TEST_DATABASE_URL;
let db: Client | null = connectionString
  ? new Client({ connectionString, connectionTimeoutMillis: 5000 })
  : null;
let available = false;

if (db) {
  try {
    await db.connect();
    available = true;
  } catch {
    db = null;
  }
}

const runId = randomBytes(4).toString("hex");
const createdUserIds: string[] = [];
const createdZoneIds: string[] = [];
const createdActivityIds: string[] = [];

interface TestUser {
  id: string;
  username: string;
  email: string;
}

let userSequence = 0;

async function createTestUser(label: string): Promise<TestUser> {
  if (!db) throw new Error("Test database not connected");
  userSequence += 1;
  const username = `p2${label}${userSequence}_${runId}`.slice(0, 30);
  const email = `p2-${runId}-${label}-${userSequence}@example.test`;
  const result = await db.query<{ id: string }>(
    `INSERT INTO users (name, email, username, display_name, age_confirmed_at, onboarded_at, "emailVerified")
     VALUES ($1, $2, $3, $4, now(), now(), now())
     RETURNING id`,
    [`Phase Two ${label}`, email, username, `Phase Two ${label}`],
  );
  const user = { id: result.rows[0].id, username, email };
  createdUserIds.push(user.id);
  return user;
}

async function deleteAuditLogsForTest(client: Client, userIds: string[]): Promise<void> {
  await client.query("ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_append_only");
  try {
    await client.query("DELETE FROM audit_logs WHERE actor_user_id = ANY($1::uuid[])", [userIds]);
  } finally {
    await client.query("ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_append_only");
  }
}

async function expectAppError(
  promise: Promise<unknown>,
  code: string,
  status: number,
): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    expect((error as AppError).status).toBe(status);
    return;
  }
  throw new Error(`Expected AppError ${code} (${status}) but the call succeeded`);
}

const zoneBase = {
  purpose: "Neighbourhood volunteers making the area cleaner and safer.",
  category: "Community",
  description:
    "A test Zone for Phase 2 integration checks. Members share clean-up activities and keep each other safe.",
  scope: "local",
  safetyGuidance:
    "Meet in public places, tell someone where you are going and report any unsafe situation.",
  rules: [
    {
      title: "Be respectful",
      body: "Treat every member with respect and never share private addresses.",
    },
  ],
  location: { isOnline: false, areaLabel: "Bengaluru", countryCode: "IN", lat: 12.97, lng: 77.59 },
};

function futureWallTimes(daysAhead = 5): { startLocal: string; endLocal: string } {
  const start = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const y = start.getUTCFullYear();
  const m = String(start.getUTCMonth() + 1).padStart(2, "0");
  const d = String(start.getUTCDate()).padStart(2, "0");
  return { startLocal: `${y}-${m}-${d}T10:00`, endLocal: `${y}-${m}-${d}T12:00` };
}

const suite = available ? describe : describe.skip;

suite("Phase 2 integration (disposable test database)", () => {
  let zonesService: typeof import("@/modules/zones/service");
  let activitiesService: typeof import("@/modules/activities/service");
  let discoveryService: typeof import("@/modules/discovery/service");
  let uploadsService: typeof import("@/modules/uploads/service");
  let safetyService: typeof import("@/modules/safety/service");
  let usersService: typeof import("@/modules/users/service");

  beforeAll(async () => {
    zonesService = await import("@/modules/zones/service");
    activitiesService = await import("@/modules/activities/service");
    discoveryService = await import("@/modules/discovery/service");
    uploadsService = await import("@/modules/uploads/service");
    safetyService = await import("@/modules/safety/service");
    usersService = await import("@/modules/users/service");
  });

  afterAll(async () => {
    if (!db) return;
    const client = db;
    try {
      if (createdUserIds.length > 0) {
        await client.query(
          "DELETE FROM activities WHERE created_by = ANY($1::uuid[]) OR zone_id = ANY($2::uuid[])",
          [createdUserIds, createdZoneIds],
        );
        await client.query("DELETE FROM uploaded_assets WHERE owner_user_id = ANY($1::uuid[])", [
          createdUserIds,
        ]);
        await client.query(
          "DELETE FROM zones WHERE owner_id = ANY($1::uuid[]) OR id = ANY($2::uuid[])",
          [createdUserIds, createdZoneIds],
        );
        await deleteAuditLogsForTest(client, createdUserIds);
        await client.query(
          `DELETE FROM job_outbox
           WHERE payload->>'userId' = ANY($1::text[])
              OR payload->>'zoneId' = ANY($2::text[])
              OR payload->>'activityId' = ANY($3::text[])`,
          [createdUserIds, createdZoneIds, createdActivityIds],
        );
        for (const userId of createdUserIds) {
          await client.query("DELETE FROM rate_limits WHERE key LIKE '%' || $1 || '%'", [userId]);
        }
        await client.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [createdUserIds]);
      }
    } finally {
      await client.end();
    }
  });

  it("creates Zones with unique slugs, owner membership and database constraints", async () => {
    const owner = await createTestUser("owner");
    const name = `Clean Lake ${runId}`;
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name,
      visibility: "public",
      joinPolicy: "request",
    });
    createdZoneIds.push(zone.id);

    expect(zone.slug).toBe(`clean-lake-${runId}`);
    expect(zone.ownerId).toBe(owner.id);
    expect(zone.viewerRole).toBe("owner");
    expect(zone.viewerCanModerate).toBe(true);
    expect(zone.viewerCanTransfer).toBe(true);
    expect(zone.joinAction).toBe("already_member");
    expect(zone.latCoarse).toBe(12.97);
    expect(zone.lngCoarse).toBe(77.59);
    expect(zone.rules).toHaveLength(1);

    const membership = await db!.query<{ role: string }>(
      "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
      [zone.id, owner.id],
    );
    expect(membership.rows[0]?.role).toBe("owner");

    // Unique (zone_id, user_id) membership constraint.
    await expect(
      db!.query("INSERT INTO zone_members (zone_id, user_id, role) VALUES ($1, $2, 'member')", [
        zone.id,
        owner.id,
      ]),
    ).rejects.toMatchObject({ code: "23505" });

    const duplicate = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(duplicate.id);
    expect(duplicate.slug).not.toBe(zone.slug);
    expect(duplicate.slug.startsWith(zone.slug)).toBe(true);

    // Reserved slugs / path segments cannot collide with app routes.
    const reserved = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: "Invite",
      visibility: "unlisted",
      joinPolicy: "open",
    });
    createdZoneIds.push(reserved.id);
    expect(reserved.slug).toBe("zone-invite");
    expect(reserved.visibility).toBe("unlisted");
  });

  it("enforces request-to-join, moderation powers and owner-only role changes", async () => {
    const owner = await createTestUser("owner");
    const requester = await createTestUser("ask");
    const second = await createTestUser("second");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Request Zone ${runId}`,
      visibility: "public",
      joinPolicy: "request",
    });
    createdZoneIds.push(zone.id);

    // Strangers can view a public Zone and see the request action.
    const preview = await zonesService.getZoneBySlug(requester.id, zone.slug);
    expect(preview?.joinAction).toBe("request");
    expect(preview?.members).toBeNull();

    const request = await zonesService.joinZone(requester.id, zone.slug, {
      message: "I live nearby.",
    });
    expect(request.status).toBe("pending");
    expect(request.requestId).toBeTruthy();
    await expectAppError(
      zonesService.joinZone(requester.id, zone.slug, {}),
      "REQUEST_PENDING",
      409,
    );
    const secondRequest = await zonesService.joinZone(second.id, zone.slug, {});
    expect(secondRequest.status).toBe("pending");

    const management = await zonesService.getZoneManagement(owner.id, zone.slug);
    expect(management?.joinRequests.map((item) => item.userId)).toContain(requester.id);

    // Only moderators/leaders/owner review requests.
    await expectAppError(
      zonesService.decideJoinRequest(requester.id, zone.slug, request.requestId!, {
        decision: "approve",
      }),
      "FORBIDDEN",
      403,
    );

    // Owner appoints the requester as moderator only after they are a member.
    const approved = await zonesService.decideJoinRequest(owner.id, zone.slug, request.requestId!, {
      decision: "approve",
    });
    expect(approved.status).toBe("approved");
    await expect(
      zonesService.decideJoinRequest(owner.id, zone.slug, request.requestId!, {
        decision: "approve",
      }),
    ).rejects.toBeInstanceOf(AppError);

    await zonesService.changeMemberRole(owner.id, zone.slug, requester.id, { role: "moderator" });
    const promoted = await db!.query<{ role: string }>(
      "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
      [zone.id, requester.id],
    );
    expect(promoted.rows[0]?.role).toBe("moderator");

    // Moderator can now approve, but cannot change roles or grant ownership.
    const secondDecision = await zonesService.decideJoinRequest(
      requester.id,
      zone.slug,
      secondRequest.requestId!,
      {
        decision: "approve",
      },
    );
    expect(secondDecision.status).toBe("approved");
    await expectAppError(
      zonesService.changeMemberRole(requester.id, zone.slug, second.id, { role: "leader" }),
      "FORBIDDEN",
      403,
    );
    await expect(
      zonesService.changeMemberRole(owner.id, zone.slug, requester.id, { role: "owner" }),
    ).rejects.toBeInstanceOf(AppError);
    await expectAppError(
      zonesService.changeMemberRole(owner.id, zone.slug, owner.id, { role: "leader" }),
      "CANNOT_CHANGE_OWN_ROLE",
      409,
    );

    // The last owner cannot leave.
    await expectAppError(zonesService.leaveZone(owner.id, zone.slug), "LAST_OWNER", 409);

    // Owner can transfer after exact confirmation, after which the old owner is a leader.
    await expectAppError(
      zonesService.transferOwnership(owner.id, zone.slug, {
        toUserId: requester.id,
        confirmText: "wrong name",
      }),
      "CONFIRMATION_MISMATCH",
      422,
    );
    await zonesService.transferOwnership(owner.id, zone.slug, {
      toUserId: requester.id,
      confirmText: zone.name,
    });
    const roles = await db!.query<{ user_id: string; role: string }>(
      "SELECT user_id, role FROM zone_members WHERE zone_id = $1",
      [zone.id],
    );
    const byUser = new Map(roles.rows.map((row) => [row.user_id, row.role]));
    expect(byUser.get(requester.id)).toBe("owner");
    expect(byUser.get(owner.id)).toBe("leader");

    // Archived Zones reject joining and are hidden from discovery.
    await expectAppError(
      zonesService.archiveZone(requester.id, zone.slug, { confirmText: "wrong" }),
      "CONFIRMATION_MISMATCH",
      422,
    );
    await zonesService.archiveZone(requester.id, zone.slug, { confirmText: zone.name });
    expect((await zonesService.getZoneBySlug(requester.id, zone.slug))?.archived).toBe(true);
  });

  it("keeps private Zones hidden and grants membership only through single-use invites", async () => {
    const owner = await createTestUser("owner");
    const guest = await createTestUser("guest");
    const third = await createTestUser("third");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Secret Garden ${runId}`,
      visibility: "private",
      joinPolicy: "invite_only",
    });
    createdZoneIds.push(zone.id);

    expect(await zonesService.getZoneBySlug(guest.id, zone.slug)).toBeNull();
    await expectAppError(zonesService.joinZone(guest.id, zone.slug, {}), "NOT_FOUND", 404);

    const discovery = await discoveryService.discover(guest.id, {
      kind: "zones",
      lat: 12.97,
      lng: 77.59,
      radiusKm: 25,
    });
    expect(discovery.zones?.items.map((item) => item.id)).not.toContain(zone.id);

    // Non-members cannot report or interact with a private Zone.
    await expectAppError(
      safetyService.submitReport(guest.id, {
        targetType: "zone",
        targetId: zone.id,
        reason: "spam",
      }),
      "NOT_FOUND",
      404,
    );

    const invite = await zonesService.createInvite(owner.id, zone.slug, {
      role: "moderator",
      expiresInDays: 7,
    });
    expect(invite.invite.role).toBe("moderator");
    expect(invite.token.length).toBeGreaterThanOrEqual(32);
    expect(invite.url).toContain("/zones/invite/");
    const stored = await db!.query<{
      token_hash: string;
      revoked_at: string | null;
      accepted_at: string | null;
    }>("SELECT token_hash, revoked_at, accepted_at FROM zone_invites WHERE id = $1", [
      invite.invite.id,
    ]);
    expect(stored.rows[0]?.revoked_at).toBeNull();
    expect(stored.rows[0]?.accepted_at).toBeNull();
    expect(stored.rows[0]?.token_hash).not.toBe(invite.token);

    const invitePreview = await zonesService.previewInvite(guest.id, invite.token);
    expect(invitePreview?.status).toBe("active");
    expect(invitePreview?.zone?.name).toBe(zone.name);
    expect(invitePreview?.alreadyMember).toBe(false);

    const accepted = await zonesService.acceptInvite(guest.id, invite.token);
    expect(accepted).toEqual({ slug: zone.slug, role: "moderator" });
    const memberView = await zonesService.getZoneBySlug(guest.id, zone.slug);
    expect(memberView?.viewerRole).toBe("moderator");

    // Token is single-use; a second person cannot reuse it.
    await expectAppError(zonesService.acceptInvite(third.id, invite.token), "INVITE_INACTIVE", 409);
    expect(await zonesService.getZoneBySlug(third.id, zone.slug)).toBeNull();

    // Revoked invites cannot be accepted.
    const secondInvite = await zonesService.createInvite(owner.id, zone.slug, { role: "member" });
    await zonesService.revokeInvite(owner.id, zone.slug, secondInvite.invite.id);
    await expectAppError(
      zonesService.acceptInvite(third.id, secondInvite.token),
      "INVITE_INACTIVE",
      409,
    );
  });

  it("handles RSVP capacity races, private venues and manual attendance", async () => {
    const owner = await createTestUser("owner");
    const first = await createTestUser("first");
    const second = await createTestUser("second");
    const outsider = await createTestUser("outsider");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Lake Cleanup ${runId}`,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(zone.id);
    await zonesService.joinZone(first.id, zone.slug, {});
    await zonesService.joinZone(second.id, zone.slug, {});

    const { startLocal, endLocal } = futureWallTimes();
    const activity = await activitiesService.createActivity(owner.id, {
      zoneId: zone.id,
      title: "Lake shore clean-up",
      description: "We will clean the east shore together and sort recyclables at the park gate.",
      format: "offline",
      startLocal,
      endLocal,
      timezone: "UTC",
      capacity: 1,
      category: "Environment",
      accessibility: ["step_free", "family_friendly"],
      safetyNotes: "Wear closed shoes, bring water and stay away from the water edge at all times.",
      cancellationPolicy: "Cancelled if heavy rain is forecast; updates are posted here.",
      venueVisibility: "rsvp",
      areaLabel: "Bengaluru",
      countryCode: "IN",
      lat: 12.9716,
      lng: 77.5946,
      exactVenueName: "East gate bench",
      exactVenueAddress: "East gate, lakeside park",
    });
    createdActivityIds.push(activity.id);
    expect(activity.latCoarse).toBe(12.97);
    expect(activity.goingCount).toBe(0);

    // Exact venue is hidden from a non-member before RSVP.
    const outsiderView = await activitiesService.getActivityById(outsider.id, activity.id);
    expect(outsiderView?.venueRevealed).toBe(false);
    expect(outsiderView?.exactVenue).toBeNull();
    expect(outsiderView?.viewerCanRsvp).toBe(true);

    const firstView = await activitiesService.getActivityById(first.id, activity.id);
    expect(firstView?.exactVenue).toBeNull();
    expect(firstView?.participants).toBeNull();

    const rsvp = await activitiesService.rsvpActivity(first.id, activity.id);
    expect(rsvp).toMatchObject({
      status: "going",
      goingCount: 1,
      alreadyGoing: false,
      capacityState: "full",
    });

    // Repeated RSVP is idempotent and does not consume a second seat.
    const repeat = await activitiesService.rsvpActivity(first.id, activity.id);
    expect(repeat).toMatchObject({ alreadyGoing: true, goingCount: 1 });

    // The second attendee sees "full" — waitlists are deferred.
    await expectAppError(
      activitiesService.rsvpActivity(second.id, activity.id),
      "ACTIVITY_FULL",
      409,
    );

    // Database enforces one RSVP row per user/activity.
    await expect(
      db!.query(
        "INSERT INTO activity_rsvps (activity_id, user_id, status) VALUES ($1, $2, 'going')",
        [activity.id, first.id],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    // Once going, the first participant sees exact venue, join details and the participant list.
    const goingView = await activitiesService.getActivityById(first.id, activity.id);
    expect(goingView?.venueRevealed).toBe(true);
    expect(goingView?.exactVenue?.address).toBe("East gate, lakeside park");
    expect(goingView?.participants?.map((item) => item.userId)).toContain(first.id);
    expect(goingView?.participants?.[0]?.attended).toBeNull();

    const cancelled = await activitiesService.cancelRsvp(first.id, activity.id);
    expect(cancelled).toMatchObject({ status: "cancelled", cancelled: true, goingCount: 0 });
    const reRsvp = await activitiesService.rsvpActivity(first.id, activity.id);
    expect(reRsvp).toMatchObject({ alreadyGoing: false, goingCount: 1 });

    // Only the host or Zone leaders can mark manual attendance.
    await expectAppError(
      activitiesService.markAttendance(second.id, activity.id, {
        userId: first.id,
        attended: true,
      }),
      "FORBIDDEN",
      403,
    );
    await activitiesService.markAttendance(owner.id, activity.id, {
      userId: first.id,
      attended: true,
    });
    const sheet = await activitiesService.getAttendanceSheet(owner.id, activity.id);
    expect(sheet.participants.find((item) => item.userId === first.id)?.attended).toBe(true);

    // Cancel requires a reason; exact venue is then hidden from attendees as well.
    await expectAppError(
      activitiesService.cancelActivity(owner.id, activity.id, { reason: "no" }),
      "INVALID_INPUT",
      422,
    );
    const cancelledActivity = await activitiesService.cancelActivity(owner.id, activity.id, {
      reason: "Heavy rain forecast for the whole morning.",
    });
    expect(cancelledActivity.status).toBe("cancelled");
    const afterCancel = await activitiesService.getActivityById(first.id, activity.id);
    expect(afterCancel?.status).toBe("cancelled");
    expect(afterCancel?.exactVenue).toBeNull();
    expect(afterCancel?.venueRevealed).toBe(false);
    expect(afterCancel?.onlineJoinUrl).toBeNull();
    await expectAppError(
      activitiesService.rsvpActivity(second.id, activity.id),
      "ACTIVITY_CANCELLED",
      409,
    );

    // Private Zone activities are 404 to non-members.
    const privateZone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Private Events ${runId}`,
      visibility: "private",
      joinPolicy: "invite_only",
    });
    createdZoneIds.push(privateZone.id);
    const privateActivity = await activitiesService.createActivity(owner.id, {
      zoneId: privateZone.id,
      title: "Members-only planning call",
      description:
        "An online planning call for members of the private Zone to organise next steps.",
      format: "online",
      startLocal,
      endLocal,
      timezone: "UTC",
      capacity: null,
      category: "Community",
      accessibility: [],
      safetyNotes: "Join with your camera optional. Never share another member's personal details.",
      cancellationPolicy: "The host will reschedule if fewer than three members can attend.",
      venueVisibility: "rsvp",
      onlineJoinUrl: "https://meet.example.com/private-planning",
    });
    createdActivityIds.push(privateActivity.id);
    expect(await activitiesService.getActivityById(outsider.id, privateActivity.id)).toBeNull();
    await expectAppError(
      activitiesService.rsvpActivity(outsider.id, privateActivity.id),
      "NOT_FOUND",
      404,
    );
  });

  it("authorizes upload intents, generates server-owned paths and enforces pending quotas", async () => {
    const owner = await createTestUser("owner");
    const member = await createTestUser("member");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Cover Zone ${runId}`,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(zone.id);
    await zonesService.joinZone(member.id, zone.slug, {});

    const intent = {
      purpose: "zone_cover" as const,
      mimeType: "image/jpeg",
      sizeBytes: 250_000,
      width: 1200,
      height: 675,
      parentId: zone.id,
    };

    // Client-supplied folder/publicId are ignored (stripped by schema).
    const signed = await uploadsService.requestUploadSignature(owner.id, {
      ...intent,
      folder: "evil/path",
      publicId: "attacker-chosen",
    });
    expect(signed.folder).toBe(`zonbify/zones/${zone.id}/covers`);
    expect(signed.publicId).toMatch(/^zb_[0-9a-f]{32}$/);
    expect(signed.eager).toContain("fl_strip_profile");
    expect(signed.signature).toMatch(/^[0-9a-f]{40}$/);
    expect(signed.uploadUrl).toContain("api.cloudinary.com");
    const stored = await db!.query<{ folder: string; provider_public_id: string; status: string }>(
      "SELECT folder, provider_public_id, status FROM uploaded_assets WHERE id = $1",
      [signed.assetId],
    );
    expect(stored.rows[0]).toEqual({
      folder: `zonbify/zones/${zone.id}/covers`,
      provider_public_id: signed.publicId,
      status: "pending",
    });

    // Non-editors cannot request a cover for someone else's Zone.
    await expectAppError(
      uploadsService.requestUploadSignature(member.id, intent),
      "FORBIDDEN",
      403,
    );

    // File type and size are validated before signing.
    await expectAppError(
      uploadsService.requestUploadSignature(owner.id, { ...intent, mimeType: "image/gif" }),
      "INVALID_UPLOAD",
      422,
    );
    await expectAppError(
      uploadsService.requestUploadSignature(owner.id, { ...intent, sizeBytes: 6 * 1024 * 1024 }),
      "INVALID_UPLOAD",
      422,
    );
    await expectAppError(
      uploadsService.requestUploadSignature(owner.id, { ...intent, width: 399, height: 225 }),
      "INVALID_UPLOAD",
      422,
    );

    // Four more intents reach the pending quota of five; the sixth is blocked.
    for (let i = 0; i < 4; i += 1) {
      const next = await uploadsService.requestUploadSignature(owner.id, intent);
      expect(next.assetId).not.toBe(signed.assetId);
    }
    await expectAppError(
      uploadsService.requestUploadSignature(owner.id, intent),
      "UPLOAD_QUOTA",
      429,
    );
  });

  it("records safety reports once, hides blocked profiles and blocks contact until unblocked", async () => {
    const owner = await createTestUser("owner");
    const other = await createTestUser("other");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Safety Zone ${runId}`,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(zone.id);

    // Self-report is rejected; duplicate open reports return 409; reporter identity is never exposed by target.
    await expectAppError(
      safetyService.submitReport(owner.id, {
        targetType: "user",
        targetId: owner.id,
        reason: "other",
      }),
      "CANNOT_REPORT_SELF",
      403,
    );
    const report = await safetyService.submitReport(owner.id, {
      targetType: "user",
      targetId: other.id,
      reason: "spam",
      details: "Repeated unsolicited messages.",
    });
    expect(report.status).toBe("open");
    const storedReport = await db!.query<{ reporter_id: string }>(
      "SELECT reporter_id FROM reports WHERE id = $1",
      [report.id],
    );
    expect(storedReport.rows[0]?.reporter_id).toBe(owner.id);
    await expectAppError(
      safetyService.submitReport(owner.id, {
        targetType: "user",
        targetId: other.id,
        reason: "harassment",
      }),
      "ALREADY_REPORTED",
      409,
    );
    await expectAppError(
      safetyService.submitReport(owner.id, {
        targetType: "activity",
        targetId: zone.id,
        reason: "spam",
      }),
      "NOT_FOUND",
      404,
    );

    // Block hides profiles both ways and prevents the blocked user from joining the blocker's Zone.
    await safetyService.blockUser(owner.id, { userId: other.id });
    expect(await usersService.getPublicProfile(other.username, owner.id)).toBeNull();
    await expectAppError(zonesService.joinZone(other.id, zone.slug, {}), "FORBIDDEN", 403);

    await safetyService.unblockUser(owner.id, other.id);
    const profile = await usersService.getPublicProfile(other.username, owner.id);
    expect(profile?.username).toBe(other.username);
    const joined = await zonesService.joinZone(other.id, zone.slug, {});
    expect(joined.status).toBe("joined");

    // Muting hides a category or Zone without blocking its members.
    await safetyService.muteTarget(other.id, { targetType: "zone", zoneId: zone.id });
    const mutes = await safetyService.listMutes(other.id);
    expect(mutes.some((mute) => mute.zoneId === zone.id)).toBe(true);
    await safetyService.unmuteById(other.id, mutes[0].id);
    expect(await safetyService.listMutes(other.id)).toHaveLength(0);
  });
});
