import "server-only";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import {
  canViewProfileField,
  PROFILE_FIELDS,
  VISIBILITY_LABELS,
  type ProfileField,
  type ProfileVisibility,
} from "@/lib/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import {
  onboardingSchema,
  privacyUpdateSchema,
  profileUpdateSchema,
  usernameChangeSchema,
  usernameSchema,
  type ProfileLink,
  type UserSkill,
} from "@/modules/users/schema";
import * as repository from "@/modules/users/repository";
import type { UserRecord } from "@/modules/users/repository";
import { hasBlockBetween } from "@/modules/safety/repository";
import { getAccountStanding, isDiscoveryRestricted } from "@/lib/account-status";

export interface OwnProfile {
  user: UserRecord;
  interests: string[];
  skills: UserSkill[];
  privacy: Record<ProfileField, ProfileVisibility>;
  availableSkills: { name: string; slug: string }[];
}

export interface PublicProfile {
  userId: string;
  username: string;
  displayName: string;
  image?: string;
  bio?: string;
  cityLabel?: string;
  interests?: string[];
  skills?: UserSkill[];
  links?: ProfileLink[];
  sharedZone?: { slug: string; name: string } | null;
  isOwner: boolean;
  hiddenFields: ProfileField[];
}

export async function getOwnProfile(userId: string): Promise<OwnProfile | null> {
  const user = await repository.findUserById(userId);
  if (!user) return null;
  const [interests, skills, privacy, availableSkills] = await Promise.all([
    repository.listInterests(userId),
    repository.listUserSkills(userId),
    repository.getPrivacySettings(userId),
    repository.listSkills(),
  ]);
  return { user, interests, skills, privacy, availableSkills };
}

export async function completeOnboarding(userId: string, rawInput: unknown) {
  const parsed = onboardingSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "INVALID_INPUT",
      "Check the highlighted fields.",
      422,
      parsed.error.flatten().fieldErrors,
    );
  }
  const user = await repository.findUserById(userId);
  if (!user) {
    throw new NotFoundError("Account not found.");
  }
  if (user.onboardedAt) {
    throw new AppError("ALREADY_ONBOARDED", "Your account is already set up.", 409);
  }
  if (await repository.isUsernameTaken(parsed.data.username, userId)) {
    throw new AppError("USERNAME_TAKEN", "That username is already taken.", 409, {
      username: ["That username is already taken."],
    });
  }
  return repository.saveOnboarding(userId, parsed.data);
}

export async function checkUsernameAvailability(
  userId: string,
  rawUsername: unknown,
): Promise<{ available: boolean; message: string }> {
  const policy = RATE_LIMIT_POLICIES.usernameCheck;
  const rate = await consumeRateLimit(
    `username:check:${userId}`,
    policy.limit,
    policy.windowSeconds,
  );
  if (!rate.allowed) {
    throw new RateLimitedError(rate.retryAfterSeconds);
  }
  const parsed = usernameSchema.safeParse(rawUsername);
  if (!parsed.success) {
    return {
      available: false,
      message: parsed.error.issues[0]?.message ?? "Pick a valid username.",
    };
  }
  const taken = await repository.isUsernameTaken(parsed.data, userId);
  return taken
    ? { available: false, message: "That username is already taken." }
    : { available: true, message: "Username is available." };
}

export async function updateProfile(userId: string, rawInput: unknown): Promise<OwnProfile> {
  const parsed = profileUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "INVALID_INPUT",
      "Check the highlighted fields.",
      422,
      parsed.error.flatten().fieldErrors,
    );
  }
  const user = await repository.findUserById(userId);
  if (!user) throw new NotFoundError("Account not found.");
  if (!user.onboardedAt) {
    throw new AppError("ONBOARDING_REQUIRED", "Finish onboarding first.", 409);
  }
  await repository.updateProfile(userId, parsed.data);
  const profile = await getOwnProfile(userId);
  if (!profile) throw new NotFoundError("Account not found.");
  return profile;
}

export async function updatePrivacy(userId: string, rawInput: unknown): Promise<OwnProfile> {
  const parsed = privacyUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("INVALID_INPUT", "Pick a valid visibility option.", 422);
  }
  await repository.updatePrivacySettings(userId, parsed.data);
  const profile = await getOwnProfile(userId);
  if (!profile) throw new NotFoundError("Account not found.");
  return profile;
}

export async function changeUsername(userId: string, rawInput: unknown) {
  const parsed = usernameChangeSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "INVALID_INPUT",
      "Check the highlighted fields.",
      422,
      parsed.error.flatten().fieldErrors,
    );
  }
  const policy = RATE_LIMIT_POLICIES.usernameChange;
  const rate = await consumeRateLimit(
    `username:change:${userId}`,
    policy.limit,
    policy.windowSeconds,
  );
  if (!rate.allowed) {
    throw new RateLimitedError(rate.retryAfterSeconds);
  }
  const user = await repository.findUserById(userId);
  if (!user) throw new NotFoundError("Account not found.");
  if (user.username === parsed.data.username) {
    throw new AppError("USERNAME_UNCHANGED", "That is already your username.", 422, {
      username: ["That is already your username."],
    });
  }
  if (await repository.isUsernameTaken(parsed.data.username, userId)) {
    throw new AppError("USERNAME_TAKEN", "That username is already taken.", 409, {
      username: ["That username is already taken."],
    });
  }
  return repository.updateUsername(userId, parsed.data.username);
}

export async function getPublicProfile(
  rawUsername: string,
  viewerId: string | null,
): Promise<PublicProfile | null> {
  const parsed = usernameSchema.safeParse(rawUsername);
  if (!parsed.success) return null;
  const user = await repository.findUserByUsername(parsed.data);
  if (!user) return null;

  const isOwner = viewerId !== null && viewerId === user.id;

  // Blocking is immediate and symmetric for profile visibility: a blocked user
  // (either direction) gets the same response as a missing profile.
  if (viewerId && !isOwner && (await hasBlockBetween(viewerId, user.id))) {
    return null;
  }
  if (!isOwner) {
    const standing = await getAccountStanding(user.id);
    if (isDiscoveryRestricted(standing)) return null;
  }

  const [privacy, interests, skills, sharedZone] = await Promise.all([
    repository.getPrivacySettings(user.id),
    repository.listInterests(user.id),
    repository.listUserSkills(user.id),
    viewerId && !isOwner ? repository.findSharedZone(viewerId, user.id) : Promise.resolve(null),
  ]);

  const hiddenFields: ProfileField[] = [];
  const visible = (field: ProfileField): boolean => {
    const allowed = canViewProfileField({
      visibility: privacy[field],
      viewerId,
      ownerId: user.id,
      sharedZone: sharedZone !== null,
    });
    if (!allowed) hiddenFields.push(field);
    return allowed;
  };

  const profile: PublicProfile = {
    userId: user.id,
    username: user.username ?? parsed.data,
    displayName: user.displayName ?? user.name ?? user.username ?? "Zonbify member",
    sharedZone,
    isOwner,
    hiddenFields,
  };

  if (visible("avatar") && user.image) profile.image = user.image;
  if (visible("bio") && user.bio) profile.bio = user.bio;
  if (visible("city_label") && user.cityLabel) profile.cityLabel = user.cityLabel;
  if (visible("interests")) profile.interests = interests;
  if (visible("skills")) profile.skills = skills;
  if (visible("links")) profile.links = user.links;

  return profile;
}

export function visibilityLabel(visibility: ProfileVisibility): string {
  return VISIBILITY_LABELS[visibility];
}

export async function listAvailableSkills() {
  return repository.listSkills();
}

export async function getProfileStats(userId: string) {
  const profile = await getOwnProfile(userId);
  if (!profile) return null;
  return {
    interests: profile.interests.length,
    skills: profile.skills.length,
    links: profile.user.links.length,
    fields: PROFILE_FIELDS.length,
  };
}
