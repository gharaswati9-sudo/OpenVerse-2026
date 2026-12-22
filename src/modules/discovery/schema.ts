import { z } from "zod";
import { ZONE_CATEGORIES } from "@/modules/zones/policy";
import { ACCESSIBILITY_KEYS } from "@/modules/activities/policy";
import { DATE_FILTERS, DISCOVERY_KINDS, DISCOVERY_MODES } from "@/modules/discovery/policy";

const trimmedOptional = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

const coerceBoolean = z.preprocess((value) => {
  if (value === "true" || value === "1" || value === true) return true;
  if (value === "false" || value === "0" || value === false) return false;
  return value;
}, z.boolean().default(false));

export const discoveryQuerySchema = z
  .object({
    kind: z.enum(DISCOVERY_KINDS).default("all"),
    lat: z.preprocess(
      (value) => (value === undefined || value === "" ? undefined : value),
      z.coerce.number().finite().min(-90).max(90).optional(),
    ),
    lng: z.preprocess(
      (value) => (value === undefined || value === "" ? undefined : value),
      z.coerce.number().finite().min(-180).max(180).optional(),
    ),
    radiusKm: z.preprocess(
      (value) => (value === undefined || value === "" ? undefined : value),
      z.coerce.number().finite().optional(),
    ),
    category: z.preprocess(
      (value) => (value === "" || value === "all" ? undefined : value),
      z.enum(ZONE_CATEGORIES).optional(),
    ),
    mode: z.preprocess(
      (value) => (value === "" || value === "any" ? undefined : value),
      z.enum(DISCOVERY_MODES).optional(),
    ),
    date: z.enum(DATE_FILTERS).default("any"),
    accessibility: z.preprocess(
      (value) => (value === "" || value === undefined ? undefined : value),
      z.string().max(200).optional(),
    ),
    q: trimmedOptional(80),
    onlineOnly: coerceBoolean,
    cursor: trimmedOptional(512),
    limit: z.preprocess(
      (value) => (value === undefined || value === "" ? undefined : value),
      z.coerce.number().int().min(1).max(20).default(10),
    ),
  })
  .superRefine((value, ctx) => {
    if ((value.lat === undefined) !== (value.lng === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["lat"],
        message: "Provide both a latitude and a longitude, or neither for global discovery.",
      });
    }
  });

export type DiscoveryQuery = z.infer<typeof discoveryQuerySchema>;

export const locationSearchQuerySchema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters.").max(80),
});

export const locationSearchInputSchema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters.").max(80, "Use at most 80 characters."),
});

export const setCityInputSchema = z.object({
  label: z.string().trim().min(2).max(80),
  areaLabel: z.string().trim().min(2).max(80).optional(),
  countryCode: z
    .string()
    .trim()
    .max(2)
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z]{2}$/.test(value), "Use a 2-letter country code.")
    .optional(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

export const useOnceInputSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  accuracyMeters: z.number().finite().min(0).max(100_000).optional(),
});

const cityFields = {
  label: z.string().trim().min(2, "Pick a city from the results.").max(80),
  areaLabel: z.string().trim().min(2).max(80).optional(),
  countryCode: z
    .string()
    .trim()
    .max(2)
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z]{2}$/.test(value), "Use a 2-letter country code.")
    .optional(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
};

export const locationActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_city"), ...cityFields }),
  z.object({
    action: z.literal("use_once"),
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    accuracyMeters: z.number().finite().min(0).max(100_000).optional(),
  }),
  z.object({ action: z.literal("disable") }),
  z.object({ action: z.literal("enable") }),
  z.object({ action: z.literal("clear") }),
  z.object({ action: z.literal("global") }),
  z.object({ action: z.literal("people_opt_in"), optIn: z.boolean() }),
]);

export type LocationActionInput = z.infer<typeof locationActionSchema>;

export const savedPlaceInputSchema = z.object({
  label: z.string().trim().min(2, "Give this place a name.").max(80),
  areaLabel: z.string().trim().min(2).max(80).optional(),
  countryCode: z
    .string()
    .trim()
    .max(2)
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z]{2}$/.test(value), "Use a 2-letter country code.")
    .optional(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

export const accessibilityFilterSchema = z.array(z.enum(ACCESSIBILITY_KEYS)).max(7);
