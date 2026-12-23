import { z } from "zod";
import { NOTIFICATION_FILTERS, ZONE_POST_KINDS } from "@/modules/communication/policy";

const optionalCursor = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(512).optional(),
);

export const postListQuerySchema = z.object({
  cursor: optionalCursor,
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export const createPostSchema = z.object({
  kind: z.enum(ZONE_POST_KINDS).default("discussion"),
  title: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters.")
    .max(120, "Use at most 120 characters."),
  body: z
    .string()
    .trim()
    .min(1, "Write something first.")
    .max(5000, "Use at most 5000 characters."),
});

export const commentListQuerySchema = z.object({
  cursor: optionalCursor,
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write a comment first.")
    .max(2000, "Use at most 2000 characters."),
});

export const feedQuerySchema = z.object({
  cursor: optionalCursor,
  limit: z.coerce.number().int().min(1).max(30).default(20),
});

export const notificationListQuerySchema = z.object({
  filter: z.enum(NOTIFICATION_FILTERS).default("all"),
  cursor: optionalCursor,
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const updateNotificationSchema = z.object({
  read: z.boolean(),
});

export const notificationPreferencesSchema = z.object({
  inApp: z.boolean(),
  email: z.boolean(),
});

export const outboxEmailPayloadSchema = z.object({
  to: z.string().trim().email("Use a valid email address."),
  subject: z.string().trim().min(1).max(200),
  text: z.string().min(1).max(10_000),
  html: z.string().max(50_000).optional(),
  template: z.string().trim().min(2).max(80).default("notification"),
  userId: z.string().uuid().optional(),
  idempotencyKey: z.string().trim().min(1).max(200).optional(),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type OutboxEmailPayload = z.infer<typeof outboxEmailPayloadSchema>;
