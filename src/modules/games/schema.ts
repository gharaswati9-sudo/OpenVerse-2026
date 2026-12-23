import { z } from "zod";
import { WALL_TIME_PATTERN, isValidTimeZone } from "@/lib/time";
import { ENGINE_GAME_TYPES, MAX_MOVE_LOG_ENTRIES } from "@/modules/games/engines";
import { GAME_DIFFICULTIES } from "@/modules/games/types";

const trimmedOptional = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

const slugField = z
  .string()
  .trim()
  .transform((value) => value.toLowerCase())
  .pipe(
    z
      .string()
      .min(3, "Use at least 3 characters.")
      .max(60, "Use at most 60 characters.")
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens."),
  );

const configField = z.record(z.string(), z.unknown());

export const createGameSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters.").max(80).optional(),
  slug: slugField.optional(),
  description: z.string().trim().min(10).max(1000).optional(),
  rules: z.string().trim().min(10).max(5000).optional(),
  gameType: z.enum(ENGINE_GAME_TYPES).optional(),
  difficulty: z.enum(GAME_DIFFICULTIES).default("normal"),
  config: configField.default({}),
  active: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10000).default(0),
});

export const createGameAdminSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters.").max(80),
  slug: slugField,
  description: z.string().trim().min(10, "Use at least 10 characters.").max(1000),
  rules: z.string().trim().min(10, "Use at least 10 characters.").max(5000),
  gameType: z.enum(ENGINE_GAME_TYPES),
  difficulty: z.enum(GAME_DIFFICULTIES).default("normal"),
  config: configField.default({}),
  active: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10000).default(0),
});

export const updateGameAdminSchema = z
  .object({
    name: z.string().trim().min(2, "Use at least 2 characters.").max(80).optional(),
    slug: slugField.optional(),
    description: z.string().trim().min(10).max(1000).optional(),
    rules: z.string().trim().min(10).max(5000).optional(),
    gameType: z.enum(ENGINE_GAME_TYPES).optional(),
    difficulty: z.enum(GAME_DIFFICULTIES).optional(),
    config: configField.optional(),
    active: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
  })
  .refine(
    (value) => Object.values(value).some((item) => item !== undefined),
    "Change at least one field.",
  );

export const createGameEventSchema = z.object({
  zoneId: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }, z.string().uuid("Pick a valid Zone.").nullable()),
  gameId: z.string().uuid("Pick a valid game."),
  title: z.string().trim().min(3, "Use at least 3 characters.").max(120),
  description: z.string().trim().min(10, "Use at least 10 characters.").max(3000),
  eligibility: trimmedOptional(300),
  timezone: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .refine((value) => isValidTimeZone(value), "Pick a valid timezone."),
  startLocal: z.string().trim().regex(WALL_TIME_PATTERN, "Pick a valid start date and time."),
  endLocal: z.string().trim().regex(WALL_TIME_PATTERN, "Pick a valid end date and time."),
  submissionOpensLocal: z
    .string()
    .trim()
    .regex(WALL_TIME_PATTERN, "Pick a valid submission open date and time."),
  submissionClosesLocal: z
    .string()
    .trim()
    .regex(WALL_TIME_PATTERN, "Pick a valid submission close date and time."),
  attemptLimit: z.coerce
    .number()
    .int("Use a whole number.")
    .min(1, "Allow at least 1 attempt.")
    .max(20, "Allow at most 20 attempts."),
  recognition: z.string().trim().min(3, "Describe the recognition.").max(500),
  cancellationPolicy: z.string().trim().min(5, "Describe the cancellation policy.").max(500),
});

export const cancelGameEventSchema = z.object({
  reason: z.string().trim().min(3, "Tell participants why this event is cancelled.").max(500),
});

export const gameEventListQuerySchema = z.object({
  scope: z.enum(["upcoming", "past", "all"]).default("upcoming"),
  zoneId: trimmedOptional(64),
  zoneSlug: trimmedOptional(64),
  gameId: trimmedOptional(64),
  gameSlug: trimmedOptional(64),
  cursor: trimmedOptional(512),
  limit: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.coerce.number().int().min(1).max(50).default(20),
  ),
});

export const sessionTokenSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{64}$/i, "Invalid session token.");

export const createGameSessionSchema = z.object({
  eventId: z.string().uuid("Pick a valid game event."),
});

export const submitScoreSchema = z.object({
  token: sessionTokenSchema,
  moves: z.array(z.unknown()).max(MAX_MOVE_LOG_ENTRIES, "Move log is too long."),
  durationMs: z.coerce
    .number()
    .finite()
    .min(0, "Duration cannot be negative.")
    .max(86_400_000, "Duration is too long.")
    .transform((value) => Math.round(value)),
  idempotencyKey: z
    .preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.string().trim().min(8, "Use at least 8 characters.").max(128).optional(),
    )
    .optional(),
});

export const adjustScoreSchema = z.object({
  newScore: z.coerce
    .number()
    .int("Use a whole score.")
    .min(0, "Score cannot be negative.")
    .max(1_000_000, "Score is too high."),
  reason: z.string().trim().min(3, "Add a short reason.").max(1000),
});

export type CreateGameInput = z.infer<typeof createGameSchema>;
export type UpdateGameInput = z.infer<typeof updateGameAdminSchema>;
export type CreateGameEventInput = z.infer<typeof createGameEventSchema>;
export type SubmitScoreInput = z.infer<typeof submitScoreSchema>;
export type GameEventListQuery = z.infer<typeof gameEventListQuerySchema>;
