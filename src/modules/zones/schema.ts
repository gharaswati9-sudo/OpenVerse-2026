import { z } from "zod";
import {
  ASSIGNABLE_ZONE_ROLES,
  INVITABLE_ZONE_ROLES,
  ZONE_CATEGORIES,
  ZONE_JOIN_POLICIES,
  ZONE_SCOPES,
  ZONE_VISIBILITIES,
} from "@/modules/zones/policy";

const trimmedOptional = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

export const zoneRuleInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters.")
    .max(80, "Use at most 80 characters."),
  body: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters.")
    .max(500, "Use at most 500 characters."),
});

export const zoneRulesSchema = z
  .array(zoneRuleInputSchema)
  .min(1, "Add at least one rule so members know what to expect.")
  .max(10, "Add up to 10 rules.");

export const zoneLocationInputSchema = z
  .object({
    isOnline: z.boolean().default(false),
    areaLabel: trimmedOptional(80),
    countryCode: trimmedOptional(2)
      .refine(
        (value) => value === undefined || /^[a-zA-Z]{2}$/.test(value),
        "Use a 2-letter country code.",
      )
      .transform((value) => value?.toUpperCase()),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.isOnline) return;
    if (!value.areaLabel || value.areaLabel.length < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["areaLabel"],
        message: "Pick a city or area, or mark the Zone as online.",
      });
    }
    if (value.lat === undefined || value.lng === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["lat"],
        message: "Pick a city or area from the search results.",
      });
    }
  });

const zoneFields = {
  name: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters.")
    .max(80, "Use at most 80 characters."),
  purpose: z
    .string()
    .trim()
    .min(10, "Use at least 10 characters.")
    .max(160, "Use at most 160 characters."),
  category: z.enum(ZONE_CATEGORIES),
  description: z
    .string()
    .trim()
    .min(20, "Use at least 20 characters.")
    .max(2000, "Use at most 2000 characters."),
  visibility: z.enum(ZONE_VISIBILITIES),
  joinPolicy: z.enum(ZONE_JOIN_POLICIES),
  scope: z.enum(ZONE_SCOPES),
  safetyGuidance: z
    .string()
    .trim()
    .min(20, "Add safety guidance for members (at least 20 characters).")
    .max(1000, "Use at most 1000 characters."),
  coverAssetId: z.string().uuid().nullable().optional(),
  rules: zoneRulesSchema,
  location: zoneLocationInputSchema.optional(),
};

export const createZoneSchema = z.object(zoneFields);

export const updateZoneSchema = z.object({
  name: zoneFields.name.optional(),
  purpose: zoneFields.purpose.optional(),
  category: zoneFields.category.optional(),
  description: zoneFields.description.optional(),
  visibility: zoneFields.visibility.optional(),
  joinPolicy: zoneFields.joinPolicy.optional(),
  scope: zoneFields.scope.optional(),
  safetyGuidance: zoneFields.safetyGuidance.optional(),
  coverAssetId: z.preprocess(
    (value) => (value === "" ? null : value),
    z.string().uuid().nullable().optional(),
  ),
  rules: zoneRulesSchema.optional(),
  location: zoneLocationInputSchema.optional(),
  clearLocation: z.boolean().optional(),
});

export const memberPermissionsSchema = z.object({
  canCreateActivities: z.boolean(),
  canInviteMembers: z.boolean(),
});

export const zoneRoleChangeSchema = z.object({
  role: z.enum(ASSIGNABLE_ZONE_ROLES),
});

export const joinRequestCreateSchema = z.object({
  message: trimmedOptional(300),
});

export const joinRequestDecisionSchema = z.object({
  decision: z.enum(["approve", "decline"]),
});

export const inviteCreateSchema = z.object({
  role: z.enum(INVITABLE_ZONE_ROLES).default("member"),
  expiresInDays: z.coerce.number().int().min(1).max(14).default(7),
});

export const transferOwnershipSchema = z.object({
  toUserId: z.string().uuid("Pick a member."),
  confirmText: z.string().trim().min(1, "Type the Zone name to confirm.").max(80),
});

export const confirmZoneNameSchema = z.object({
  confirmText: z.string().trim().min(1, "Type the Zone name to confirm.").max(80),
});

export const zoneListQuerySchema = z.object({
  q: trimmedOptional(80),
  category: z.enum(ZONE_CATEGORIES).optional(),
  cursor: trimmedOptional(512),
  limit: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.coerce.number().int().min(1).max(20).default(12),
  ),
});

export const zoneSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Invalid Zone address.")
  .min(3)
  .max(60);

export type ZoneRuleInput = z.infer<typeof zoneRuleInputSchema>;
export type ZoneLocationInput = z.infer<typeof zoneLocationInputSchema>;
export type CreateZoneInput = z.infer<typeof createZoneSchema>;
export type UpdateZoneInput = z.infer<typeof updateZoneSchema>;
export type MemberPermissionsInput = z.infer<typeof memberPermissionsSchema>;
export type InviteCreateInput = z.infer<typeof inviteCreateSchema>;
export type ZoneListQuery = z.infer<typeof zoneListQuerySchema>;
