import { z } from "zod";
import { MUTE_TARGET_TYPES, REPORT_REASONS, REPORT_TARGET_TYPES } from "@/modules/safety/policy";

const trimmedOptional = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: z.string().uuid("Pick a valid target."),
  reason: z.enum(REPORT_REASONS),
  details: trimmedOptional(1000),
});

export const blockUserSchema = z.object({
  userId: z.string().uuid("Pick a valid member."),
});

export const createMuteSchema = z.discriminatedUnion("targetType", [
  z.object({
    targetType: z.literal("zone"),
    zoneId: z.string().uuid("Pick a valid Zone."),
  }),
  z.object({
    targetType: z.literal("category"),
    category: z
      .string()
      .trim()
      .min(2, "Use at least 2 characters.")
      .max(40, "Use at most 40 characters."),
  }),
]);

export const muteTargetTypeSchema = z.enum(MUTE_TARGET_TYPES);

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type CreateMuteInput = z.infer<typeof createMuteSchema>;
