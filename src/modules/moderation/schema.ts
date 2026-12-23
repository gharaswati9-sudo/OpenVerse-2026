import { z } from "zod";
import { PLATFORM_ROLES } from "@/lib/permissions";
import {
  APPEAL_STATUSES,
  MODERATION_ACTION_TYPES,
  MODERATION_CASE_STATUSES,
  MODERATION_PRIORITIES,
  MODERATION_TARGET_TYPES,
} from "@/modules/moderation/policy";

const trimmedOptional = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

const optionalIsoDate = z.preprocess((value) => {
  if (value === "" || value === null) return undefined;
  return value;
}, z.string().datetime().optional());

const nullableIsoDate = z.preprocess((value) => {
  if (value === "") return null;
  return value;
}, z.string().datetime().nullable().optional());

const listLimit = (max: number, fallback: number) =>
  z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.coerce.number().int().min(1).max(max).default(fallback),
  );

export const caseListQuerySchema = z.object({
  status: z.enum(MODERATION_CASE_STATUSES).optional(),
  priority: z.enum(MODERATION_PRIORITIES).optional(),
  targetType: z.enum(MODERATION_TARGET_TYPES).optional(),
  q: trimmedOptional(100),
  cursor: trimmedOptional(512),
  limit: listLimit(50, 20),
});

export const moderationActionSchema = z.object({
  actionType: z.enum(MODERATION_ACTION_TYPES),
  reason: z.string().trim().min(3, "Give a reason of at least 3 characters.").max(1000),
  caseId: z.string().uuid().optional(),
  targetType: z.enum(MODERATION_TARGET_TYPES).optional(),
  targetId: z.string().uuid().optional(),
  targetUserId: z.string().uuid().optional(),
  zoneId: z.string().uuid().optional(),
  expiresAt: optionalIsoDate,
});

export const updateCaseSchema = z.object({
  status: z.enum(MODERATION_CASE_STATUSES),
  priority: z.enum(MODERATION_PRIORITIES).optional(),
  resolutionNote: trimmedOptional(2000),
});

export const reportQueueQuerySchema = caseListQuerySchema;

export const appealCreateSchema = z.object({
  actionId: z.string().uuid("Pick a moderation action."),
  reason: z
    .string()
    .trim()
    .min(10, "Explain your appeal in at least 10 characters.")
    .max(2000, "Keep your appeal under 2000 characters."),
});

export const appealReviewSchema = z.object({
  status: z.enum(["reviewing", "upheld", "overturned", "dismissed"]),
  resolutionNote: trimmedOptional(2000),
});

export const appealListQuerySchema = z.object({
  status: z.enum(APPEAL_STATUSES).optional(),
  q: trimmedOptional(100),
  cursor: trimmedOptional(512),
  limit: listLimit(50, 20),
});

export const adminUserListQuerySchema = z.object({
  q: trimmedOptional(120),
  role: z.enum(PLATFORM_ROLES).optional(),
  cursor: trimmedOptional(512),
  limit: listLimit(50, 20),
});

export const ADMIN_CONTENT_TYPES = [
  "post",
  "comment",
  "quest",
  "submission",
  "game_event",
  "activity",
  "problem",
] as const;
export type AdminContentType = (typeof ADMIN_CONTENT_TYPES)[number];

export const adminContentQuerySchema = z.object({
  type: z.enum(ADMIN_CONTENT_TYPES).optional(),
  q: trimmedOptional(100),
  cursor: trimmedOptional(512),
  limit: listLimit(50, 25),
});

export const adminAuditQuerySchema = z.object({
  entityType: trimmedOptional(60),
  action: trimmedOptional(80),
  actor: trimmedOptional(100),
  cursor: trimmedOptional(512),
  limit: listLimit(100, 50),
});

export const CATEGORY_KINDS = ["zone", "problem", "quest", "game"] as const;

export const createCategorySchema = z.object({
  kind: z.enum(CATEGORY_KINDS),
  value: z.string().trim().min(2, "Use at least 2 characters.").max(40),
  label: z.string().trim().min(2, "Use at least 2 characters.").max(80),
  active: z.boolean().default(true),
  sortOrder: z.preprocess(
    (value) => (value === "" || value === undefined ? undefined : value),
    z.coerce.number().int().min(0).max(10000).default(0),
  ),
});

export const updateCategorySchema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  active: z.boolean().optional(),
  sortOrder: z.preprocess(
    (value) => (value === "" || value === undefined ? undefined : value),
    z.coerce.number().int().min(0).max(10000).optional(),
  ),
});

export const createBadgeVersionSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]{2,60}$/, "Use lowercase letters, numbers and underscores."),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(3).max(500),
  criteria: z.record(z.string(), z.unknown()).default({}),
  evidenceRequired: z.boolean().default(false),
});

export const toggleBadgeSchema = z.object({
  active: z.boolean(),
});

export const createQuestTemplateSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{2,60}$/, "Use lowercase letters, numbers and hyphens."),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(2000),
  defaults: z.record(z.string(), z.unknown()).default({}),
  active: z.boolean().default(true),
});

export const updateQuestTemplateSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  defaults: z.record(z.string(), z.unknown()).optional(),
  active: z.boolean().optional(),
});

export const upsertFeatureFlagSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]{2,60}$/, "Use lowercase letters, numbers and underscores."),
  enabled: z.boolean(),
  description: z.string().trim().max(200).default(""),
});

export const createAnnouncementSchema = z.object({
  body: z.string().trim().min(3, "Use at least 3 characters.").max(500),
  tone: z.enum(["info", "warning", "success"]).default("info"),
  active: z.boolean().default(true),
  startsAt: optionalIsoDate,
  endsAt: optionalIsoDate,
});

export const updateAnnouncementSchema = z.object({
  body: z.string().trim().min(3).max(500).optional(),
  tone: z.enum(["info", "warning", "success"]).optional(),
  active: z.boolean().optional(),
  startsAt: nullableIsoDate,
  endsAt: nullableIsoDate,
});

export type CaseListQuery = z.infer<typeof caseListQuerySchema>;
export type ModerationActionInput = z.infer<typeof moderationActionSchema>;
export type UpdateCaseInput = z.infer<typeof updateCaseSchema>;
export type AppealCreateInput = z.infer<typeof appealCreateSchema>;
export type AppealReviewInput = z.infer<typeof appealReviewSchema>;
export type AppealListQuery = z.infer<typeof appealListQuerySchema>;
export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;
export type AdminContentQuery = z.infer<typeof adminContentQuerySchema>;
export type AdminAuditQuery = z.infer<typeof adminAuditQuerySchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateBadgeVersionInput = z.infer<typeof createBadgeVersionSchema>;
export type CreateQuestTemplateInput = z.infer<typeof createQuestTemplateSchema>;
export type UpdateQuestTemplateInput = z.infer<typeof updateQuestTemplateSchema>;
export type UpsertFeatureFlagInput = z.infer<typeof upsertFeatureFlagSchema>;
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
export type UpdateAnnouncementInput = z.infer<typeof updateAnnouncementSchema>;
