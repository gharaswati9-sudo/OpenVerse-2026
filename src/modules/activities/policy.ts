// Pure Activities policy: visibility, venue privacy, RSVP/capacity and roles.
// No DB, no network.

import {
  ZONE_ROLES,
  type MemberPermissions,
  type ZoneRole,
  type ZoneVisibility,
} from "@/modules/zones/policy";

export const ACTIVITY_FORMATS = ["online", "offline", "hybrid"] as const;
export type ActivityFormat = (typeof ACTIVITY_FORMATS)[number];

export const VENUE_VISIBILITIES = ["public", "members", "rsvp"] as const;
export type VenueVisibility = (typeof VENUE_VISIBILITIES)[number];

export const ACTIVITY_FORMAT_LABELS: Record<ActivityFormat, string> = {
  online: "Online",
  offline: "In person",
  hybrid: "Hybrid",
};

export const VENUE_VISIBILITY_LABELS: Record<VenueVisibility, string> = {
  public: "Anyone who can view the activity",
  members: "Zone members only",
  rsvp: "People with a going RSVP only",
};

export const VENUE_VISIBILITY_HINTS: Record<VenueVisibility, string> = {
  public:
    "Only use this for public venues. Never publish a private home as a public meeting point.",
  members: "Zone members can see the exact venue before RSVPing.",
  rsvp: "Exact venue details unlock after someone RSVPs. Approximate area stays public.",
};

export const ACCESSIBILITY_OPTIONS = [
  { key: "wheelchair_accessible", label: "Wheelchair accessible" },
  { key: "step_free", label: "Step-free access" },
  { key: "quiet_space", label: "Quiet space available" },
  { key: "captions", label: "Live captions" },
  { key: "interpreter", label: "Sign language interpreter" },
  { key: "sensory_friendly", label: "Sensory-friendly" },
  { key: "family_friendly", label: "Family friendly" },
] as const;

export const ACCESSIBILITY_KEYS = ACCESSIBILITY_OPTIONS.map((item) => item.key) as [
  "wheelchair_accessible",
  "step_free",
  "quiet_space",
  "captions",
  "interpreter",
  "sensory_friendly",
  "family_friendly",
];
export type AccessibilityKey = (typeof ACCESSIBILITY_KEYS)[number];

export function accessibilityLabel(key: string): string {
  return ACCESSIBILITY_OPTIONS.find((item) => item.key === key)?.label ?? key;
}

export function isActivityFormat(value: unknown): value is ActivityFormat {
  return typeof value === "string" && (ACTIVITY_FORMATS as readonly string[]).includes(value);
}

export function isVenueVisibility(value: unknown): value is VenueVisibility {
  return typeof value === "string" && (VENUE_VISIBILITIES as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Capacity
// ---------------------------------------------------------------------------

export type CapacityState = "unlimited" | "open" | "full";

export interface CapacityInfo {
  state: CapacityState;
  remaining: number | null;
}

/** Capacity 0 is valid and means the activity is full (no seats). Waitlists are deferred. */
export function capacityInfo(
  capacity: number | null | undefined,
  goingCount: number,
): CapacityInfo {
  if (capacity === null || capacity === undefined) {
    return { state: "unlimited", remaining: null };
  }
  const safeCapacity = Math.max(0, Math.trunc(capacity));
  const safeGoing = Math.max(0, goingCount);
  if (safeGoing >= safeCapacity) return { state: "full", remaining: 0 };
  return { state: "open", remaining: safeCapacity - safeGoing };
}

// ---------------------------------------------------------------------------
// Viewing and roles
// ---------------------------------------------------------------------------

export interface ActivityVisibilityInput {
  zoneVisibility: ZoneVisibility;
  zoneDeleted?: boolean;
  viewerZoneRole?: ZoneRole | null;
  viewerId?: string | null;
  hostId?: string | null;
  zoneOwnerId?: string | null;
  /** True when the viewer and the host or Zone owner have blocked each other. */
  blockedWithOrganizers?: boolean;
}

/**
 * Private Zone activities are 404 to non-members. Public/unlisted Zone activities
 * can be opened by link. Blocked users cannot see each other's activities.
 */
export function canViewActivity(input: ActivityVisibilityInput): boolean {
  if (input.zoneDeleted) return false;
  const isOrganizer =
    Boolean(input.viewerId) &&
    (input.viewerId === input.hostId || input.viewerId === input.zoneOwnerId);
  if (input.blockedWithOrganizers && !isOrganizer) return false;
  if (input.zoneVisibility === "private" && !input.viewerZoneRole) return false;
  return true;
}

export interface ActivityOrganizerInput {
  viewerId: string;
  hostId: string;
  zoneOwnerId: string;
  zoneRole: ZoneRole | null | undefined;
}

/** Host or Zone owner/leader can edit, cancel and manage attendance. */
export function isActivityOrganizer(input: ActivityOrganizerInput): boolean {
  if (input.viewerId === input.hostId) return true;
  const role = input.zoneRole ?? null;
  return role === "owner" || role === "leader";
}

export function canManageActivity(
  input: ActivityOrganizerInput & { memberPermissions?: MemberPermissions },
): boolean {
  return isActivityOrganizer(input);
}

// ---------------------------------------------------------------------------
// Venue privacy
// ---------------------------------------------------------------------------

export interface VenueAccessInput {
  format: ActivityFormat;
  venueVisibility: VenueVisibility;
  cancelled?: boolean;
  isOrganizer: boolean;
  viewerZoneRole?: ZoneRole | null;
  hasGoingRsvp: boolean;
}

/** Exact venue details are only serialized for viewers who pass this check. */
export function canSeeExactVenue(input: VenueAccessInput): boolean {
  if (input.format === "online") return false;
  if (input.isOrganizer) return true;
  if (input.cancelled) return false;
  if (input.venueVisibility === "public") return true;
  if (input.venueVisibility === "members") return Boolean(input.viewerZoneRole);
  // "rsvp" is the default: approved/going participants only.
  return input.hasGoingRsvp;
}

/** Online join links are only shared with organizers and going participants. */
export function canSeeOnlineJoinUrl(input: {
  format: ActivityFormat;
  cancelled?: boolean;
  isOrganizer: boolean;
  hasGoingRsvp: boolean;
}): boolean {
  if (input.format === "offline") return false;
  if (input.isOrganizer) return true;
  if (input.cancelled) return false;
  return input.hasGoingRsvp;
}

export function venueRevealHint(input: {
  format: ActivityFormat;
  venueVisibility: VenueVisibility;
  cancelled?: boolean;
  isOrganizer: boolean;
  hasGoingRsvp: boolean;
  viewerIsZoneMember: boolean;
}): string {
  if (input.format === "online")
    return "This activity is online. The join link is shared with participants.";
  if (input.isOrganizer) return "You are an organizer, so you can see the exact venue.";
  if (input.cancelled) return "This activity was cancelled.";
  if (input.venueVisibility === "public") return "Exact venue is public for this activity.";
  if (input.hasGoingRsvp) return "You are going, so the exact venue is visible to you.";
  if (input.venueVisibility === "members") {
    return input.viewerIsZoneMember
      ? "Exact venue is visible to Zone members."
      : "Exact venue is visible to Zone members only. Join the Zone to see it.";
  }
  return "Exact venue unlocks after you RSVP.";
}

/** Public/going participants summary list is limited to organizers and going participants. */
export function canViewParticipantList(input: {
  isOrganizer: boolean;
  hasGoingRsvp: boolean;
}): boolean {
  return input.isOrganizer || input.hasGoingRsvp;
}

// ---------------------------------------------------------------------------
// RSVP
// ---------------------------------------------------------------------------

export type RsvpDecision =
  | { status: "allowed"; alreadyGoing: boolean }
  | { status: "already_going" }
  | { status: "forbidden"; code: string; httpStatus: 403 | 404 | 409; message: string };

export interface RsvpInput {
  activityStatus: "published" | "cancelled";
  startAt: string | Date;
  endAt: string | Date;
  capacity: number | null;
  goingCount: number;
  existingRsvp: "going" | "cancelled" | null;
  zoneVisibility: ZoneVisibility;
  viewerZoneRole: ZoneRole | null;
  isHost: boolean;
  blockedWithOrganizers: boolean;
  now?: Date;
}

/**
 * Transactional capacity rules: capacity 0 is full, cancelled/ended activities
 * are closed, repeated RSVP is idempotent, waitlists are deferred (clear "full").
 */
export function evaluateRsvp(input: RsvpInput): RsvpDecision {
  if (input.zoneVisibility === "private" && !input.viewerZoneRole) {
    return { status: "forbidden", code: "NOT_FOUND", httpStatus: 404, message: "Not found." };
  }
  if (input.blockedWithOrganizers && !input.isHost) {
    return {
      status: "forbidden",
      code: "FORBIDDEN",
      httpStatus: 403,
      message: "You cannot RSVP to this activity.",
    };
  }
  if (input.existingRsvp === "going") {
    return { status: "already_going" };
  }
  if (input.activityStatus === "cancelled") {
    return {
      status: "forbidden",
      code: "ACTIVITY_CANCELLED",
      httpStatus: 409,
      message: "This activity was cancelled.",
    };
  }
  const now = input.now ?? new Date();
  if (new Date(input.endAt).getTime() <= now.getTime()) {
    return {
      status: "forbidden",
      code: "ACTIVITY_ENDED",
      httpStatus: 409,
      message: "This activity has already ended.",
    };
  }
  if (new Date(input.startAt).getTime() <= now.getTime()) {
    return {
      status: "forbidden",
      code: "ACTIVITY_STARTED",
      httpStatus: 409,
      message: "This activity has already started. Contact the host if you are attending.",
    };
  }
  const cap = capacityInfo(input.capacity, input.goingCount);
  if (cap.state === "full") {
    return {
      status: "forbidden",
      code: "ACTIVITY_FULL",
      httpStatus: 409,
      message: "This activity is full.",
    };
  }
  return { status: "allowed", alreadyGoing: false };
}

/** Whether a viewer can mark or clear attendance for an activity (manual only). */
export function canMarkAttendance(input: ActivityOrganizerInput): boolean {
  return isActivityOrganizer(input);
}

export const ALL_ZONE_ROLES = ZONE_ROLES;
