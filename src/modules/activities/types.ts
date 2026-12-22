import type { ActivityFormat, CapacityState, VenueVisibility } from "@/modules/activities/policy";
import type { DistanceBandInfo } from "@/lib/maps/geo";

export interface ActivitySummary {
  id: string;
  title: string;
  description: string;
  format: ActivityFormat;
  startAt: string;
  endAt: string;
  timezone: string;
  category: string;
  hostName: string;
  hostUsername: string | null;
  hostImage: string | null;
  hostLabel: string | null;
  zoneId: string;
  zoneSlug: string;
  zoneName: string;
  capacity: number | null;
  goingCount: number;
  capacityState: CapacityState;
  remainingSeats: number | null;
  status: "published" | "cancelled";
  accessibility: string[];
  venueVisibility: VenueVisibility;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number | null;
  lngCoarse: number | null;
  viewerRsvp: "going" | "cancelled" | null;
  isOrganizer: boolean;
  createdAt: string;
  cancelledAt: string | null;
  distanceBand?: DistanceBandInfo | null;
}

export interface ActivityParticipantView {
  userId: string;
  username: string;
  displayName: string;
  image: string | null;
  rsvpCreatedAt: string;
  /** Only populated for organizers; null for everyone else. */
  attended: boolean | null;
  markedAt: string | null;
}

export interface ActivityDetail extends ActivitySummary {
  eligibility: string | null;
  safetyNotes: string;
  cancellationPolicy: string;
  cancelReason: string | null;
  exactVenue: {
    name: string | null;
    address: string | null;
    notes: string | null;
  } | null;
  venueRevealed: boolean;
  venueHint: string;
  onlineJoinUrl: string | null;
  viewerCanManage: boolean;
  viewerCanRsvp: boolean;
  rsvpBlockedReason: string | null;
  viewerZoneRole: "owner" | "leader" | "moderator" | "member" | null;
  zoneRules: { id: string; title: string; body: string }[];
  participants: ActivityParticipantView[] | null;
  participantCount: number;
}

export interface ActivityListResult {
  items: ActivitySummary[];
  nextCursor: string | null;
}
