import { z } from "zod";
import { PROFILE_FIELDS, PROFILE_VISIBILITIES } from "@/lib/permissions";

export const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;

export const RESERVED_USERNAMES = new Set([
  "admin",
  "api",
  "auth",
  "signin",
  "signout",
  "onboarding",
  "profile",
  "settings",
  "home",
  "radar",
  "zones",
  "quests",
  "activities",
  "learn",
  "rooms",
  "inbox",
  "about",
  "safety",
  "terms",
  "privacy",
  "support",
  "help",
  "login",
  "logout",
  "me",
  "new",
  "edit",
  "u",
  "static",
  "public",
  "assets",
  "brand",
  "zonbify",
  "moderator",
  "moderators",
]);

export const SKILL_LEVELS = ["learning", "beginner", "intermediate", "advanced"] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const SKILL_LEVEL_LABELS: Record<SkillLevel, string> = {
  learning: "Learning",
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const INTEREST_SUGGESTIONS = [
  "Technology",
  "Design",
  "Community",
  "Sustainability",
  "Art",
  "Music",
  "Sports",
  "Education",
  "Entrepreneurship",
  "Volunteering",
  "Photography",
  "Writing",
] as const;

const trimmedOptional = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => USERNAME_REGEX.test(value), {
    message: "Use 3–30 lowercase letters, numbers or underscores.",
  })
  .refine((value) => !RESERVED_USERNAMES.has(value), {
    message: "That username is reserved.",
  });

export const displayNameSchema = z.string().trim().min(2, "Use at least 2 characters.").max(60);

export const interestSchema = z.string().trim().min(2).max(40);

export const interestsSchema = z
  .array(interestSchema)
  .max(12, "Pick up to 12 interests.")
  .refine(
    (list) => new Set(list.map((item) => item.toLowerCase())).size === list.length,
    "Pick each interest once.",
  );

export const skillSchema = z.object({
  name: z.string().trim().min(2).max(60),
  level: z.enum(SKILL_LEVELS),
});

export const skillsSchema = z
  .array(skillSchema)
  .max(15, "Pick up to 15 skills.")
  .refine(
    (list) => new Set(list.map((item) => item.name.toLowerCase())).size === list.length,
    "Pick each skill once.",
  );

export const linkSchema = z.object({
  label: z.string().trim().min(1, "Add a label.").max(40),
  url: z
    .string()
    .trim()
    .max(300)
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    }, "Use an http(s) link."),
});

export const linksSchema = z
  .array(linkSchema)
  .max(5, "Add up to 5 links.")
  .refine(
    (list) => new Set(list.map((item) => item.url)).size === list.length,
    "Each link should be unique.",
  );

const ageConfirmedSchema = z.preprocess(
  (value) => value === true || value === "true" || value === "on",
  z.literal(true, { error: "Confirm that you are 18 or older." }),
);

export const onboardingSchema = z.object({
  displayName: displayNameSchema,
  username: usernameSchema,
  ageConfirmed: ageConfirmedSchema,
  cityLabel: trimmedOptional(80),
  interests: interestsSchema.default([]),
  skills: skillsSchema.default([]),
});

export const profileUpdateSchema = z.object({
  displayName: displayNameSchema,
  bio: trimmedOptional(280),
  cityLabel: trimmedOptional(80),
  interests: interestsSchema.default([]),
  skills: skillsSchema.default([]),
  links: linksSchema.default([]),
});

export const usernameChangeSchema = z.object({
  username: usernameSchema,
});

export const privacyFieldSchema = z.enum(PROFILE_FIELDS);
export const visibilitySchema = z.enum(PROFILE_VISIBILITIES);

export const privacyUpdateSchema = z.object({
  bio: visibilitySchema.optional(),
  city_label: visibilitySchema.optional(),
  interests: visibilitySchema.optional(),
  skills: visibilitySchema.optional(),
  links: visibilitySchema.optional(),
  avatar: visibilitySchema.optional(),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type UsernameChangeInput = z.infer<typeof usernameChangeSchema>;
export type PrivacyUpdateInput = z.infer<typeof privacyUpdateSchema>;
export type ProfileLink = z.infer<typeof linkSchema>;
export type UserSkill = z.infer<typeof skillSchema>;
export type ProfileField = z.infer<typeof privacyFieldSchema>;
export type ProfileVisibility = z.infer<typeof visibilitySchema>;
