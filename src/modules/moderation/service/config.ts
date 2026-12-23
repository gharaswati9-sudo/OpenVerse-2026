import "server-only";
import { AppError, NotFoundError } from "@/lib/errors";
import { withTransaction } from "@/lib/db";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { isUniqueViolation, writeAudit } from "@/modules/shared/events";
import * as repository from "@/modules/moderation/repository";
import * as schemas from "@/modules/moderation/schema";
import type {
  CreateAnnouncementInput,
  CreateBadgeVersionInput,
  CreateCategoryInput,
  CreateQuestTemplateInput,
  UpdateAnnouncementInput,
  UpdateCategoryInput,
  UpdateQuestTemplateInput,
  UpsertFeatureFlagInput,
} from "@/modules/moderation/schema";
import type {
  PlatformCategoryRecord,
  QuestTemplateRecord,
  AnnouncementRecord,
  BadgeDefinitionRecord,
  FeatureFlagRecord,
} from "@/modules/moderation/repository";
import { UUID_PATTERN, invalidInput, fieldError, enforceRateLimit, requireAdmin } from "./shared";

// ---------------------------------------------------------------------------
// Admin configuration
// ---------------------------------------------------------------------------

export interface AdminConfigResult {
  categories: PlatformCategoryRecord[];
  badges: BadgeDefinitionRecord[];
  templates: QuestTemplateRecord[];
  flags: FeatureFlagRecord[];
  announcements: AnnouncementRecord[];
}

export async function listActiveAnnouncements(): Promise<AnnouncementRecord[]> {
  return repository.listActiveAnnouncements();
}

async function enforceConfigRateLimit(actorId: string): Promise<void> {
  await enforceRateLimit(`admin:config:${actorId}`, RATE_LIMIT_POLICIES.adminConfig);
}

export async function getAdminConfig(actorId: string): Promise<AdminConfigResult> {
  await requireAdmin(actorId);
  const [categories, badges, templates, flags, announcements] = await Promise.all([
    repository.listCategories(),
    repository.listBadges(),
    repository.listQuestTemplates(),
    repository.listFeatureFlags(),
    repository.listAnnouncements(),
  ]);
  return { categories, badges, templates, flags, announcements };
}

export async function createCategory(
  actorId: string,
  rawInput: unknown,
): Promise<PlatformCategoryRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.createCategorySchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: CreateCategoryInput = parsed.data;
  try {
    return await withTransaction(async (client) => {
      const record = await repository.insertCategory(client, {
        kind: input.kind,
        value: input.value,
        label: input.label,
        active: input.active,
        sortOrder: input.sortOrder,
        createdBy: actorId,
      });
      await writeAudit(client, {
        actorUserId: actorId,
        action: "admin.config.category_created",
        entityType: "platform_category",
        entityId: record.id,
        metadata: { kind: record.kind, value: record.value, label: record.label },
      });
      return record;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("CATEGORY_EXISTS", "That category already exists for this kind.", 409);
    }
    throw error;
  }
}

export async function updateCategory(
  actorId: string,
  categoryId: string,
  rawInput: unknown,
): Promise<PlatformCategoryRecord> {
  await requireAdmin(actorId);
  if (!UUID_PATTERN.test(categoryId)) throw new NotFoundError("Category not found.");
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.updateCategorySchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpdateCategoryInput = parsed.data;
  return withTransaction(async (client) => {
    const existing = await repository.findCategoryById(categoryId);
    if (!existing) throw new NotFoundError("Category not found.");
    const updated = await repository.updateCategoryRecord(client, categoryId, {
      kind: existing.kind,
      value: existing.value,
      label: input.label ?? existing.label,
      active: input.active ?? existing.active,
      sortOrder: input.sortOrder ?? existing.sortOrder,
    });
    if (!updated) throw new NotFoundError("Category not found.");
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.category_updated",
      entityType: "platform_category",
      entityId: categoryId,
      metadata: {
        label: updated.label,
        active: updated.active,
        sortOrder: updated.sortOrder,
      },
    });
    return updated;
  });
}

export async function createBadgeVersion(
  actorId: string,
  rawInput: unknown,
): Promise<BadgeDefinitionRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.createBadgeVersionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: CreateBadgeVersionInput = parsed.data;
  return withTransaction(async (client) => {
    const record = await repository.insertBadgeVersion(client, {
      key: input.key,
      name: input.name,
      description: input.description,
      criteria: input.criteria,
      evidenceRequired: input.evidenceRequired,
      createdBy: actorId,
    });
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.badge_version_created",
      entityType: "badge_definition",
      entityId: record.id,
      metadata: { key: record.key, version: record.version, name: record.name },
    });
    return record;
  });
}

export async function toggleBadge(
  actorId: string,
  badgeId: string,
  rawInput: unknown,
): Promise<BadgeDefinitionRecord> {
  await requireAdmin(actorId);
  if (!UUID_PATTERN.test(badgeId)) throw new NotFoundError("Badge not found.");
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.toggleBadgeSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  return withTransaction(async (client) => {
    const existing = await repository.findBadgeById(badgeId);
    if (!existing) throw new NotFoundError("Badge not found.");
    const updated = await repository.setBadgeActive(client, badgeId, parsed.data.active);
    if (!updated) throw new NotFoundError("Badge not found.");
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.badge_toggled",
      entityType: "badge_definition",
      entityId: badgeId,
      metadata: { key: updated.key, version: updated.version, active: updated.active },
    });
    return updated;
  });
}

export async function createQuestTemplate(
  actorId: string,
  rawInput: unknown,
): Promise<QuestTemplateRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.createQuestTemplateSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: CreateQuestTemplateInput = parsed.data;
  try {
    return await withTransaction(async (client) => {
      const record = await repository.insertQuestTemplate(client, {
        key: input.key,
        title: input.title,
        description: input.description,
        defaults: input.defaults,
        active: input.active,
        createdBy: actorId,
      });
      await writeAudit(client, {
        actorUserId: actorId,
        action: "admin.config.quest_template_created",
        entityType: "platform_quest_template",
        entityId: record.id,
        metadata: { key: record.key, title: record.title },
      });
      return record;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("TEMPLATE_EXISTS", "A quest template with that key exists.", 409);
    }
    throw error;
  }
}

export async function updateQuestTemplate(
  actorId: string,
  templateId: string,
  rawInput: unknown,
): Promise<QuestTemplateRecord> {
  await requireAdmin(actorId);
  if (!UUID_PATTERN.test(templateId)) throw new NotFoundError("Quest template not found.");
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.updateQuestTemplateSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpdateQuestTemplateInput = parsed.data;
  return withTransaction(async (client) => {
    const existing = await repository.findQuestTemplateById(templateId);
    if (!existing) throw new NotFoundError("Quest template not found.");
    const updated = await repository.updateQuestTemplateRecord(client, templateId, {
      title: input.title ?? existing.title,
      description: input.description ?? existing.description,
      defaults: input.defaults ?? existing.defaults,
      active: input.active ?? existing.active,
    });
    if (!updated) throw new NotFoundError("Quest template not found.");
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.quest_template_updated",
      entityType: "platform_quest_template",
      entityId: templateId,
      metadata: { title: updated.title, active: updated.active },
    });
    return updated;
  });
}

export async function upsertFeatureFlag(
  actorId: string,
  rawInput: unknown,
): Promise<FeatureFlagRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.upsertFeatureFlagSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpsertFeatureFlagInput = parsed.data;
  return withTransaction(async (client) => {
    const record = await repository.upsertFeatureFlagRecord(client, {
      key: input.key,
      enabled: input.enabled,
      description: input.description,
      updatedBy: actorId,
    });
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.feature_flag_updated",
      entityType: "feature_flag",
      entityId: input.key,
      metadata: { key: input.key, enabled: input.enabled },
    });
    return record;
  });
}

function validateAnnouncementWindow(startsAt: string | null, endsAt: string | null): void {
  if (!startsAt || !endsAt) return;
  if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    throw fieldError("endsAt", "End time must be after the start time.");
  }
}

export async function createAnnouncement(
  actorId: string,
  rawInput: unknown,
): Promise<AnnouncementRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.createAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: CreateAnnouncementInput = parsed.data;
  const startsAt = input.startsAt ?? null;
  const endsAt = input.endsAt ?? null;
  validateAnnouncementWindow(startsAt, endsAt);
  return withTransaction(async (client) => {
    const record = await repository.insertAnnouncement(client, {
      body: input.body,
      tone: input.tone,
      active: input.active,
      startsAt,
      endsAt,
      createdBy: actorId,
    });
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.announcement_created",
      entityType: "announcement",
      entityId: record.id,
      metadata: { tone: record.tone, active: record.active },
    });
    return record;
  });
}

export async function updateAnnouncement(
  actorId: string,
  announcementId: string,
  rawInput: unknown,
): Promise<AnnouncementRecord> {
  await requireAdmin(actorId);
  if (!UUID_PATTERN.test(announcementId)) throw new NotFoundError("Announcement not found.");
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.updateAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpdateAnnouncementInput = parsed.data;
  return withTransaction(async (client) => {
    const existing = await repository.findAnnouncementById(announcementId);
    if (!existing) throw new NotFoundError("Announcement not found.");
    const startsAt = input.startsAt === undefined ? existing.startsAt : input.startsAt;
    const endsAt = input.endsAt === undefined ? existing.endsAt : input.endsAt;
    validateAnnouncementWindow(startsAt, endsAt);
    const updated = await repository.updateAnnouncementRecord(client, announcementId, {
      body: input.body ?? existing.body,
      tone: input.tone ?? existing.tone,
      active: input.active ?? existing.active,
      startsAt,
      endsAt,
    });
    if (!updated) throw new NotFoundError("Announcement not found.");
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.announcement_updated",
      entityType: "announcement",
      entityId: announcementId,
      metadata: { active: updated.active, tone: updated.tone },
    });
    return updated;
  });
}
