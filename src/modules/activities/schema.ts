import { z } from "zod";
import { WALL_TIME_PATTERN, isValidTimeZone } from "@/lib/time";
import {
  ACCESSIBILITY_KEYS,
  ACTIVITY_FORMATS,
  VENUE_VISIBILITIES,
} from "@/modules/activities/policy";
import { ZONE_CATEGORIES } from "@/modules/zones/policy";

const trimmedOptional = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:";
    } catch {
      return false;
    }
  }, "Use an https link.");

export const createActivitySchema = z
  .object({
    zoneId: z.string().uuid("Pick a Zone."),
    title: z
      .string()
      .trim()
      .min(3, "Use at least 3 characters.")
      .max(120, "Use at most 120 characters."),
    description: z
      .string()
      .trim()
      .min(10, "Use at least 10 characters.")
      .max(3000, "Use at most 3000 characters."),
    format: z.enum(ACTIVITY_FORMATS),
    startLocal: z.string().trim().regex(WALL_TIME_PATTERN, "Pick a valid start date and time."),
    endLocal: z.string().trim().regex(WALL_TIME_PATTERN, "Pick a valid end date and time."),
    timezone: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .refine((value) => isValidTimeZone(value), "Pick a valid timezone."),
    capacity: z
      .preprocess(
        (value) => (value === "" || value === undefined ? null : value),
        z
          .number()
          .int("Use a whole number.")
          .min(0, "Capacity cannot be negative.")
          .max(5000)
          .nullable(),
      )
      .default(null),
    eligibility: trimmedOptional(300),
    hostLabel: trimmedOptional(80),
    category: z.enum(ZONE_CATEGORIES),
    accessibility: z
      .array(z.enum(ACCESSIBILITY_KEYS))
      .max(8, "Pick up to 8 accessibility details.")
      .refine((list) => new Set(list).size === list.length, "Pick each accessibility detail once.")
      .default([]),
    safetyNotes: z
      .string()
      .trim()
      .min(20, "Add safety notes for attendees (at least 20 characters).")
      .max(1000, "Use at most 1000 characters."),
    cancellationPolicy: z
      .string()
      .trim()
      .min(5, "Describe what happens if the activity is cancelled.")
      .max(500, "Use at most 500 characters."),
    venueVisibility: z.enum(VENUE_VISIBILITIES).default("rsvp"),
    areaLabel: trimmedOptional(80),
    countryCode: trimmedOptional(2)
      .refine(
        (value) => value === undefined || /^[a-zA-Z]{2}$/.test(value),
        "Use a 2-letter country code.",
      )
      .transform((value) => value?.toUpperCase()),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
    exactVenueName: trimmedOptional(120),
    exactVenueAddress: trimmedOptional(300),
    exactVenueNotes: trimmedOptional(300),
    onlineJoinUrl: trimmedOptional(500).pipe(httpsUrl.optional()),
  })
  .superRefine((value, ctx) => {
    if ((value.lat === undefined) !== (value.lng === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["lat"],
        message: "Provide both latitude and longitude from a city search result.",
      });
    }
    if (value.format !== "online" && (!value.areaLabel || value.areaLabel.length < 2)) {
      ctx.addIssue({
        code: "custom",
        path: ["areaLabel"],
        message: "Add the approximate area so people know where to expect the activity.",
      });
    }
    if (value.hostLabel && value.hostLabel.length < 2) {
      ctx.addIssue({ code: "custom", path: ["hostLabel"], message: "Use at least 2 characters." });
    }
    if (value.startLocal >= value.endLocal) {
      ctx.addIssue({
        code: "custom",
        path: ["endLocal"],
        message: "End time must be after the start time.",
      });
    }
  });

export const cancelActivitySchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Tell attendees why the activity is being cancelled.")
    .max(300, "Use at most 300 characters."),
});

export const markAttendanceSchema = z.object({
  userId: z.string().uuid("Pick a participant."),
  attended: z.boolean(),
});

export const activityListQuerySchema = z.object({
  view: z.enum(["upcoming", "mine", "zone"]).default("upcoming"),
  zoneId: trimmedOptional(64),
  cursor: trimmedOptional(512),
  limit: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.coerce.number().int().min(1).max(20).default(12),
  ),
});

export type CreateActivityInput = z.infer<typeof createActivitySchema>;
export type ActivityListQuery = z.infer<typeof activityListQuerySchema>;
