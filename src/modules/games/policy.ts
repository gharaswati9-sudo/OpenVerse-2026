import "server-only";
import type { GameEventStatus } from "@/modules/games/types";

export type ZoneRole = "owner" | "leader" | "moderator" | "member";

export interface EventPolicyInput {
  actorId: string;
  createdBy: string | null;
  platformRole: "member" | "moderator" | "admin";
  zoneId: string | null;
  zoneRole: "owner" | "leader" | "moderator" | "member" | null;
}

/** Platform admins can schedule/manage events anywhere; Zone owners/leaders in their Zone. */
export function canCreateEventInZone(
  platformRole: string,
  zoneId: string | null,
  zoneRole: string | null,
): boolean {
  if (platformRole === "admin") return true;
  if (!zoneId) return false;
  return zoneRole === "owner" || zoneRole === "leader";
}

export function canManageEvent(input: EventPolicyInput): boolean {
  if (input.platformRole === "admin") return true;
  if (input.createdBy && input.createdBy === input.actorId) return true;
  if (input.zoneId && (input.zoneRole === "owner" || input.zoneRole === "leader")) return true;
  return false;
}

export function canViewEvent(input: {
  zoneId: string | null;
  zoneVisibility: string | null;
  zoneDeleted: boolean;
  zoneRole: string | null;
  platformRole: string;
}): boolean {
  if (input.zoneId === null) return true;
  if (input.platformRole === "admin") return true;
  if (input.zoneDeleted) return false;
  if (input.zoneRole !== null) return true;
  return input.zoneVisibility === "public" || input.zoneVisibility === "unlisted";
}

export function canParticipateInZoneEvent(input: {
  zoneId: string | null;
  zoneRole: string | null;
  platformRole: string;
}): boolean {
  if (!input.zoneId) return true;
  if (input.platformRole === "admin") return true;
  return input.zoneRole !== null;
}

export type EventPhase = "scheduled" | "active" | "submission_closed" | "ended" | "cancelled";

export interface EventTimingInput {
  status: GameEventStatus;
  startsAt: Date | string;
  endsAt: Date | string;
  submissionOpensAt: Date | string;
  submissionClosesAt: Date | string;
}

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export function resolveEventPhase(event: EventTimingInput, now: Date = new Date()): EventPhase {
  if (event.status === "cancelled") return "cancelled";
  if (event.status === "draft") return "scheduled";
  const startsAt = asDate(event.startsAt).getTime();
  const endsAt = asDate(event.endsAt).getTime();
  const closesAt = asDate(event.submissionClosesAt).getTime();
  const nowMs = now.getTime();
  if (nowMs > closesAt && nowMs > endsAt) return "ended";
  if (nowMs > endsAt) return "submission_closed";
  if (nowMs < startsAt) return "scheduled";
  return "active";
}

export function isSubmissionWindowOpen(event: EventTimingInput, now: Date = new Date()): boolean {
  if (event.status !== "published") return false;
  const nowMs = now.getTime();
  return (
    nowMs >= asDate(event.submissionOpensAt).getTime() &&
    nowMs <= asDate(event.submissionClosesAt).getTime()
  );
}

export function isPlayWindowOpen(event: EventTimingInput, now: Date = new Date()): boolean {
  if (event.status !== "published") return false;
  const nowMs = now.getTime();
  return (
    nowMs >= asDate(event.startsAt).getTime() &&
    nowMs <= asDate(event.endsAt).getTime() &&
    nowMs <= asDate(event.submissionClosesAt).getTime()
  );
}
