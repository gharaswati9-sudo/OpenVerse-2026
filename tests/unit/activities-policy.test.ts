import { describe, expect, it } from "vitest";
import {
  accessibilityLabel,
  canManageActivity,
  canMarkAttendance,
  canSeeExactVenue,
  canSeeOnlineJoinUrl,
  canViewActivity,
  canViewParticipantList,
  capacityInfo,
  evaluateRsvp,
  isActivityFormat,
  isActivityOrganizer,
  isVenueVisibility,
  venueRevealHint,
} from "@/modules/activities/policy";
import {
  activityListQuerySchema,
  cancelActivitySchema,
  createActivitySchema,
  markAttendanceSchema,
} from "@/modules/activities/schema";

const NOW = new Date("2026-12-22T10:00:00.000Z");

const validActivity = {
  zoneId: "11111111-2222-4333-8444-555555555555",
  title: "Lake clean-up morning",
  description: "We will meet at the lake gate and clean the east shore together.",
  format: "offline" as const,
  startLocal: "2026-12-24T09:00",
  endLocal: "2026-12-24T12:00",
  timezone: "Asia/Kolkata",
  capacity: 20,
  category: "Environment" as const,
  safetyNotes: "Wear closed shoes and bring drinking water. Stay away from the water edge.",
  cancellationPolicy: "Cancelled if it rains heavily; updates posted here.",
  venueVisibility: "rsvp" as const,
  areaLabel: "Bengaluru",
  lat: 12.97,
  lng: 77.59,
  exactVenueName: "East gate bench",
  exactVenueAddress: "East gate, lakeside park",
  onlineJoinUrl: undefined,
  accessibility: ["step_free"] as const,
};

describe("activity visibility and organizer policy", () => {
  it("hides private Zone activities from non-members and hides deleted Zones from everyone", () => {
    expect(canViewActivity({ zoneVisibility: "private", viewerZoneRole: null })).toBe(false);
    expect(canViewActivity({ zoneVisibility: "private", viewerZoneRole: "member" })).toBe(true);
    expect(
      canViewActivity({ zoneVisibility: "private", zoneDeleted: true, viewerZoneRole: "owner" }),
    ).toBe(false);
    expect(canViewActivity({ zoneVisibility: "public", viewerZoneRole: null })).toBe(true);
    expect(canViewActivity({ zoneVisibility: "unlisted", viewerZoneRole: null })).toBe(true);
  });

  it("hides activities between blocked users except for the organizers themselves", () => {
    expect(
      canViewActivity({
        zoneVisibility: "public",
        viewerId: "viewer",
        hostId: "host",
        blockedWithOrganizers: true,
      }),
    ).toBe(false);
    expect(
      canViewActivity({
        zoneVisibility: "public",
        viewerId: "host",
        hostId: "host",
        blockedWithOrganizers: true,
      }),
    ).toBe(true);
    expect(
      canViewActivity({
        zoneVisibility: "public",
        viewerId: "owner",
        hostId: "host",
        zoneOwnerId: "owner",
        blockedWithOrganizers: true,
      }),
    ).toBe(true);
    expect(
      canViewActivity({
        zoneVisibility: "public",
        viewerId: "viewer",
        hostId: "host",
        blockedWithOrganizers: false,
      }),
    ).toBe(true);
  });

  it("grants organizer powers to host, owner and leader only", () => {
    const base = {
      viewerId: "viewer",
      hostId: "host",
      zoneOwnerId: "owner",
      zoneRole: null as "owner" | "leader" | "moderator" | "member" | null,
    };
    expect(isActivityOrganizer({ ...base, viewerId: "host" })).toBe(true);
    expect(isActivityOrganizer({ ...base, zoneRole: "owner" })).toBe(true);
    expect(isActivityOrganizer({ ...base, viewerId: "owner" })).toBe(false);
    expect(isActivityOrganizer({ ...base, zoneRole: "leader" })).toBe(true);
    expect(isActivityOrganizer({ ...base, zoneRole: "moderator" })).toBe(false);
    expect(isActivityOrganizer({ ...base, zoneRole: "member" })).toBe(false);
    expect(isActivityOrganizer(base)).toBe(false);
    expect(canManageActivity({ ...base, zoneRole: "leader" })).toBe(true);
    expect(canMarkAttendance({ ...base, viewerId: "host" })).toBe(true);
    expect(canMarkAttendance({ ...base, zoneRole: "moderator" })).toBe(false);
  });

  it("limits participant lists to organizers and going attendees", () => {
    expect(canViewParticipantList({ isOrganizer: true, hasGoingRsvp: false })).toBe(true);
    expect(canViewParticipantList({ isOrganizer: false, hasGoingRsvp: true })).toBe(true);
    expect(canViewParticipantList({ isOrganizer: false, hasGoingRsvp: false })).toBe(false);
  });
});

describe("venue and online access policy", () => {
  it("never reveals an exact offline venue for online activities", () => {
    expect(
      canSeeExactVenue({
        format: "online",
        venueVisibility: "public",
        isOrganizer: true,
        hasGoingRsvp: true,
      }),
    ).toBe(false);
  });

  it("reveals exact venues according to visibility and attendee state", () => {
    const base = {
      format: "offline" as const,
      venueVisibility: "rsvp" as const,
      isOrganizer: false,
      viewerZoneRole: null as "owner" | "leader" | "moderator" | "member" | null,
      hasGoingRsvp: false,
    };
    expect(canSeeExactVenue({ ...base, venueVisibility: "public" })).toBe(true);
    expect(
      canSeeExactVenue({ ...base, venueVisibility: "members", viewerZoneRole: "member" }),
    ).toBe(true);
    expect(canSeeExactVenue({ ...base, venueVisibility: "members", viewerZoneRole: null })).toBe(
      false,
    );
    expect(canSeeExactVenue({ ...base, venueVisibility: "rsvp", hasGoingRsvp: true })).toBe(true);
    expect(canSeeExactVenue(base)).toBe(false);
    expect(canSeeExactVenue({ ...base, isOrganizer: true })).toBe(true);
    expect(canSeeExactVenue({ ...base, venueVisibility: "public", cancelled: true })).toBe(false);
    expect(canSeeExactVenue({ ...base, isOrganizer: true, cancelled: true })).toBe(true);
  });

  it("shares online join links only with organizers and going attendees", () => {
    const base = { format: "online" as const, isOrganizer: false, hasGoingRsvp: false };
    expect(canSeeOnlineJoinUrl(base)).toBe(false);
    expect(canSeeOnlineJoinUrl({ ...base, hasGoingRsvp: true })).toBe(true);
    expect(canSeeOnlineJoinUrl({ ...base, isOrganizer: true })).toBe(true);
    expect(canSeeOnlineJoinUrl({ ...base, hasGoingRsvp: true, cancelled: true })).toBe(false);
    expect(canSeeOnlineJoinUrl({ ...base, format: "offline", hasGoingRsvp: true })).toBe(false);
    expect(canSeeOnlineJoinUrl({ ...base, format: "hybrid", hasGoingRsvp: true })).toBe(true);
  });

  it("explains how to unlock the venue", () => {
    const base = {
      format: "offline" as const,
      venueVisibility: "rsvp" as const,
      isOrganizer: false,
      hasGoingRsvp: false,
      viewerIsZoneMember: false,
    };
    expect(venueRevealHint(base)).toContain("RSVP");
    expect(venueRevealHint({ ...base, venueVisibility: "members" })).toContain("Zone members only");
    expect(
      venueRevealHint({ ...base, venueVisibility: "members", viewerIsZoneMember: true }),
    ).toContain("Zone members");
    expect(venueRevealHint({ ...base, hasGoingRsvp: true })).toContain("going");
    expect(venueRevealHint({ ...base, format: "online" })).toContain("online");
    expect(venueRevealHint({ ...base, isOrganizer: true })).toContain("organizer");
  });
});

describe("capacity and RSVP decisions", () => {
  it("handles unlimited, open, full and zero capacity", () => {
    expect(capacityInfo(null, 5)).toEqual({ state: "unlimited", remaining: null });
    expect(capacityInfo(undefined, 5)).toEqual({ state: "unlimited", remaining: null });
    expect(capacityInfo(5, 2)).toEqual({ state: "open", remaining: 3 });
    expect(capacityInfo(5, 5)).toEqual({ state: "full", remaining: 0 });
    expect(capacityInfo(5, 8)).toEqual({ state: "full", remaining: 0 });
    expect(capacityInfo(0, 0)).toEqual({ state: "full", remaining: 0 });
    expect(capacityInfo(5, 0)).toEqual({ state: "open", remaining: 5 });
  });

  const futureStart = "2026-12-24T05:00:00.000Z";
  const futureEnd = "2026-12-24T08:00:00.000Z";
  const rsvpBase = {
    activityStatus: "published" as const,
    startAt: futureStart,
    endAt: futureEnd,
    capacity: 10 as number | null,
    goingCount: 3,
    existingRsvp: null as "going" | "cancelled" | null,
    zoneVisibility: "public" as const,
    viewerZoneRole: null as "owner" | "leader" | "moderator" | "member" | null,
    isHost: false,
    blockedWithOrganizers: false,
    now: NOW,
  };

  it("allows a normal RSVP", () => {
    expect(evaluateRsvp(rsvpBase)).toEqual({ status: "allowed", alreadyGoing: false });
  });

  it("keeps private Zone RSVPs 404 for non-members", () => {
    expect(evaluateRsvp({ ...rsvpBase, zoneVisibility: "private" })).toMatchObject({
      status: "forbidden",
      code: "NOT_FOUND",
      httpStatus: 404,
    });
    expect(
      evaluateRsvp({ ...rsvpBase, zoneVisibility: "private", viewerZoneRole: "member" }),
    ).toEqual({
      status: "allowed",
      alreadyGoing: false,
    });
  });

  it("forbids blocked users unless they are the host", () => {
    expect(evaluateRsvp({ ...rsvpBase, blockedWithOrganizers: true })).toMatchObject({
      status: "forbidden",
      code: "FORBIDDEN",
      httpStatus: 403,
    });
    expect(evaluateRsvp({ ...rsvpBase, blockedWithOrganizers: true, isHost: true })).toEqual({
      status: "allowed",
      alreadyGoing: false,
    });
  });

  it("treats repeated going RSVPs as idempotent", () => {
    expect(evaluateRsvp({ ...rsvpBase, existingRsvp: "going" })).toEqual({
      status: "already_going",
    });
    expect(
      evaluateRsvp({ ...rsvpBase, existingRsvp: "going", activityStatus: "cancelled" }),
    ).toEqual({ status: "already_going" });
  });

  it("rejects cancelled, ended, started and full activities with clear codes", () => {
    expect(evaluateRsvp({ ...rsvpBase, activityStatus: "cancelled" })).toMatchObject({
      status: "forbidden",
      code: "ACTIVITY_CANCELLED",
      httpStatus: 409,
    });
    expect(
      evaluateRsvp({ ...rsvpBase, startAt: "2026-12-20T00:00:00Z", endAt: "2026-12-20T01:00:00Z" }),
    ).toMatchObject({ status: "forbidden", code: "ACTIVITY_ENDED", httpStatus: 409 });
    expect(
      evaluateRsvp({ ...rsvpBase, startAt: "2026-12-22T09:00:00Z", endAt: "2026-12-22T12:00:00Z" }),
    ).toMatchObject({ status: "forbidden", code: "ACTIVITY_STARTED", httpStatus: 409 });
    expect(evaluateRsvp({ ...rsvpBase, capacity: 3, goingCount: 3 })).toMatchObject({
      status: "forbidden",
      code: "ACTIVITY_FULL",
      httpStatus: 409,
      message: "This activity is full.",
    });
    expect(evaluateRsvp({ ...rsvpBase, capacity: 0, goingCount: 0 })).toMatchObject({
      status: "forbidden",
      code: "ACTIVITY_FULL",
    });
    expect(evaluateRsvp({ ...rsvpBase, capacity: null, goingCount: 999 })).toEqual({
      status: "allowed",
      alreadyGoing: false,
    });
  });

  it("allows a cancelled previous RSVP to RSVP again", () => {
    expect(evaluateRsvp({ ...rsvpBase, existingRsvp: "cancelled" })).toEqual({
      status: "allowed",
      alreadyGoing: false,
    });
  });
});

describe("activity input validation", () => {
  it("accepts a complete offline activity", () => {
    const parsed = createActivitySchema.safeParse(validActivity);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.capacity).toBe(20);
      expect(parsed.data.countryCode).toBeUndefined();
      expect(parsed.data.onlineJoinUrl).toBeUndefined();
    }
  });

  it("lets online activities skip the area label but requires it offline/hybrid", () => {
    const online = createActivitySchema.safeParse({
      ...validActivity,
      format: "online",
      areaLabel: undefined,
      lat: undefined,
      lng: undefined,
      onlineJoinUrl: "https://meet.example.com/lake-cleanup",
    });
    expect(online.success).toBe(true);
    for (const format of ["offline", "hybrid"] as const) {
      expect(
        createActivitySchema.safeParse({ ...validActivity, format, areaLabel: undefined }).success,
      ).toBe(false);
    }
  });

  it("rejects bad time ranges in wall-clock time", () => {
    expect(
      createActivitySchema.safeParse({ ...validActivity, startLocal: "2026-12-24T12:00" }).success,
    ).toBe(false);
    const reversed = createActivitySchema.safeParse({
      ...validActivity,
      startLocal: "2026-12-24T13:00",
      endLocal: "2026-12-24T12:00",
    });
    expect(reversed.success).toBe(false);
    expect(
      createActivitySchema.safeParse({ ...validActivity, startLocal: "24-12-2026 09:00" }).success,
    ).toBe(false);
  });

  it("validates timezone, capacity and format", () => {
    expect(
      createActivitySchema.safeParse({ ...validActivity, timezone: "Mars/Olympus" }).success,
    ).toBe(false);
    expect(
      createActivitySchema.safeParse({ ...validActivity, timezone: "Europe/Berlin" }).success,
    ).toBe(true);
    expect(createActivitySchema.safeParse({ ...validActivity, capacity: -1 }).success).toBe(false);
    expect(createActivitySchema.safeParse({ ...validActivity, capacity: 0 }).success).toBe(true);
    expect(createActivitySchema.safeParse({ ...validActivity, capacity: 1.5 }).success).toBe(false);
    const blank = createActivitySchema.safeParse({ ...validActivity, capacity: "" });
    expect(blank.success).toBe(true);
    if (blank.success) expect(blank.data.capacity).toBeNull();
    expect(createActivitySchema.safeParse({ ...validActivity, capacity: null }).success).toBe(true);
    expect(createActivitySchema.safeParse({ ...validActivity, format: "telepathy" }).success).toBe(
      false,
    );
  });

  it("requires https online links and paired coarse coordinates", () => {
    expect(
      createActivitySchema.safeParse({
        ...validActivity,
        onlineJoinUrl: "http://meet.example.com/x",
      }).success,
    ).toBe(false);
    expect(
      createActivitySchema.safeParse({
        ...validActivity,
        format: "hybrid",
        onlineJoinUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);
    expect(
      createActivitySchema.safeParse({ ...validActivity, lat: 12.97, lng: undefined }).success,
    ).toBe(false);
    expect(
      createActivitySchema.safeParse({ ...validActivity, lat: undefined, lng: undefined }).success,
    ).toBe(true);
  });

  it("validates accessibility, category, safety notes and identifiers", () => {
    expect(
      createActivitySchema.safeParse({ ...validActivity, accessibility: ["captions", "captions"] })
        .success,
    ).toBe(false);
    expect(
      createActivitySchema.safeParse({ ...validActivity, accessibility: ["not_real"] }).success,
    ).toBe(false);
    expect(createActivitySchema.safeParse({ ...validActivity, category: "Nonsense" }).success).toBe(
      false,
    );
    expect(
      createActivitySchema.safeParse({ ...validActivity, safetyNotes: "Be careful" }).success,
    ).toBe(false);
    expect(
      createActivitySchema.safeParse({ ...validActivity, cancellationPolicy: "n/a" }).success,
    ).toBe(false);
    expect(createActivitySchema.safeParse({ ...validActivity, zoneId: "zone-1" }).success).toBe(
      false,
    );
    expect(createActivitySchema.safeParse({ ...validActivity, hostLabel: "A" }).success).toBe(
      false,
    );
    expect(
      createActivitySchema.safeParse({ ...validActivity, hostLabel: "Neighbourhood collective" })
        .success,
    ).toBe(true);
  });

  it("validates cancel, attendance and list query schemas", () => {
    expect(cancelActivitySchema.safeParse({ reason: "Heavy rain forecast" }).success).toBe(true);
    expect(cancelActivitySchema.safeParse({ reason: " " }).success).toBe(false);
    expect(cancelActivitySchema.safeParse({ reason: "no" }).success).toBe(false);

    expect(
      markAttendanceSchema.safeParse({
        userId: "11111111-2222-4333-8444-555555555555",
        attended: true,
      }).success,
    ).toBe(true);
    expect(markAttendanceSchema.safeParse({ userId: "nope", attended: true }).success).toBe(false);
    expect(
      markAttendanceSchema.safeParse({
        userId: "11111111-2222-4333-8444-555555555555",
        attended: "yes",
      }).success,
    ).toBe(false);

    const defaults = activityListQuerySchema.parse({});
    expect(defaults).toMatchObject({ view: "upcoming", limit: 12 });
    expect(
      activityListQuerySchema.parse({ view: "zone", zoneId: "z1", limit: "20" }),
    ).toMatchObject({
      view: "zone",
      zoneId: "z1",
      limit: 20,
    });
    expect(activityListQuerySchema.safeParse({ view: "everything" }).success).toBe(false);
    expect(activityListQuerySchema.safeParse({ limit: "21" }).success).toBe(false);
  });

  it("recognizes formats, venue visibilities and accessibility labels", () => {
    expect(isActivityFormat("online")).toBe(true);
    expect(isActivityFormat("hybrid")).toBe(true);
    expect(isActivityFormat("offline")).toBe(true);
    expect(isActivityFormat("other")).toBe(false);
    expect(isVenueVisibility("public")).toBe(true);
    expect(isVenueVisibility("rsvp")).toBe(true);
    expect(isVenueVisibility("members")).toBe(true);
    expect(isVenueVisibility("secret")).toBe(false);
    expect(accessibilityLabel("step_free")).toBe("Step-free access");
    expect(accessibilityLabel("unknown-key")).toBe("unknown-key");
  });
});
