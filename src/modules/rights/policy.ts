export const EXPORT_VERSION = "1.0";
export const EXPORT_ROW_LIMIT = 5000;
export const DELETION_COOLING_PERIOD_DAYS = 7;

export const DELETION_OPEN_STATUSES = ["pending_confirmation", "scheduled", "processing"] as const;

export const DELETION_CANCELLABLE_STATUSES = ["pending_confirmation", "scheduled"] as const;

export type DataRequestType = "export" | "deletion";

export type DataRequestStatus =
  "pending_confirmation" | "scheduled" | "processing" | "completed" | "failed" | "cancelled";

export interface PublicDataRequest {
  id: string;
  requestType: DataRequestType;
  status: DataRequestStatus;
  confirmedAt: string | null;
  scheduledFor: string | null;
  processingStartedAt: string | null;
  completedAt: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export const DELETION_RETENTION_POLICY = {
  coolingPeriodDays: DELETION_COOLING_PERIOD_DAYS,
  removed: [
    "Profile identifiers and contact fields (name, email, avatar, username, display name, bio, city label, links)",
    "Linked sign-in accounts and sessions",
    "Interests, skills and profile privacy settings",
    "Coarse location preferences and saved places",
    "Notifications and notification preferences",
    "Blocks and mutes",
    "Game sessions and game scores",
    "Portfolio items",
    "Zone memberships except Zones you own, and pending Zone join requests",
  ],
  anonymized: [
    "The remaining account tombstone keeps only an internal identifier, role and legal timestamps",
    "Community content you authored (Zones, posts, comments, problems, quests, submissions, votes, XP and badge history) stays attached to the anonymized account",
  ],
  retained: [
    "Safety reports, moderation cases, moderation actions and appeals",
    "Append-only audit logs",
    "Legal holds and records needed to establish, exercise or defend legal claims",
  ],
} as const;
