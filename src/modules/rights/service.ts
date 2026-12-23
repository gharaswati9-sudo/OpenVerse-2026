import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { withTransaction } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { logEvent } from "@/lib/observability";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import {
  DELETION_COOLING_PERIOD_DAYS,
  EXPORT_ROW_LIMIT,
  EXPORT_VERSION,
  type PublicDataRequest,
} from "@/modules/rights/policy";
import * as repository from "@/modules/rights/repository";
import type { ExportDataCollection, LockedDeletionRequest } from "@/modules/rights/repository";
import { confirmDeletionSchema, deletionRequestBodySchema } from "@/modules/rights/schema";
import { enqueueOutbox, isUniqueViolation, writeAudit } from "@/modules/shared/events";

export interface ExportDocument {
  version: string;
  generatedAt: string;
  profile: Record<string, unknown> | null;
  interests: string[];
  skills: Record<string, unknown>[];
  privacySettings: Record<string, unknown>[];
  ownedZones: Record<string, unknown>[];
  zoneMemberships: Record<string, unknown>[];
  problems: Record<string, unknown>[];
  problemComments: Record<string, unknown>[];
  questsCreated: Record<string, unknown>[];
  questParticipations: Record<string, unknown>[];
  submissions: Record<string, unknown>[];
  votes: Record<string, unknown>[];
  zonePosts: Record<string, unknown>[];
  comments: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
  xpTransactions: Record<string, unknown>[];
  badgeAwards: Record<string, unknown>[];
  portfolioItems: Record<string, unknown>[];
  gameSessions: Record<string, unknown>[];
  gameScores: Record<string, unknown>[];
  gameEventsCreated: Record<string, unknown>[];
  dataRequests: Record<string, unknown>[];
  metadata: {
    rowLimit: number;
    truncatedSections: string[];
  };
}

export interface ExportResult {
  request: PublicDataRequest;
  document: ExportDocument;
}

export interface DeletionRequestResult {
  request: PublicDataRequest;
  confirmationToken: string;
}

export interface DeletionProcessingEntry {
  requestId: string;
  status: "completed" | "failed" | "skipped";
  error?: string;
}

export interface ProcessDueDataRequestsResult {
  processed: number;
  completed: number;
  failed: number;
  skipped: number;
  results: DeletionProcessingEntry[];
}

function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[]> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Check the highlighted fields.",
    422,
    error.flatten().fieldErrors,
  );
}

async function enforceRateLimit(key: string, policy: { limit: number; windowSeconds: number }) {
  const result = await consumeRateLimit(key, policy.limit, policy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function tokensMatch(token: string, storedHash: string | null): boolean {
  if (!storedHash) return false;
  const computed = Buffer.from(hashToken(token), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return computed.length === stored.length && timingSafeEqual(computed, stored);
}

function generateConfirmationToken(): string {
  return randomBytes(32).toString("hex");
}

function settingsUrl(): string {
  return `${env.APP_URL.replace(/\/+$/, "")}/settings`;
}

function publicFromLocked(request: LockedDeletionRequest): PublicDataRequest {
  return {
    id: request.id,
    requestType: request.requestType,
    status: request.status,
    confirmedAt: request.confirmedAt,
    scheduledFor: request.scheduledFor,
    processingStartedAt: request.processingStartedAt,
    completedAt: request.completedAt,
    error: request.error,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

function buildExportDocument(data: ExportDataCollection, generatedAt: Date): ExportDocument {
  return {
    version: EXPORT_VERSION,
    generatedAt: generatedAt.toISOString(),
    profile: data.profile,
    interests: data.interests,
    skills: data.skills,
    privacySettings: data.privacySettings,
    ownedZones: data.ownedZones,
    zoneMemberships: data.zoneMemberships,
    problems: data.problems,
    problemComments: data.problemComments,
    questsCreated: data.questsCreated,
    questParticipations: data.questParticipations,
    submissions: data.submissions,
    votes: data.votes,
    zonePosts: data.zonePosts,
    comments: data.comments,
    notifications: data.notifications,
    xpTransactions: data.xpTransactions,
    badgeAwards: data.badgeAwards,
    portfolioItems: data.portfolioItems,
    gameSessions: data.gameSessions,
    gameScores: data.gameScores,
    gameEventsCreated: data.gameEventsCreated,
    dataRequests: data.dataRequests,
    metadata: {
      rowLimit: EXPORT_ROW_LIMIT,
      truncatedSections: data.truncatedSections,
    },
  };
}

async function queueEmail(
  client: Parameters<typeof enqueueOutbox>[0],
  payload: {
    to: string;
    subject: string;
    text: string;
    html: string;
    template: string;
    userId: string;
    idempotencyKey: string;
  },
): Promise<void> {
  await enqueueOutbox(client, "email", { ...payload });
}

export async function createExport(userId: string): Promise<ExportResult> {
  await enforceRateLimit(`export:request:${userId}`, RATE_LIMIT_POLICIES.exportRequest);

  return withTransaction(async (client) => {
    const account = await repository.findAccountForRights(client, userId, true);
    if (!account) throw new NotFoundError("Account not found.");
    if (account.deletedAt || account.anonymizedAt) {
      throw new AppError("ACCOUNT_DELETED", "This account is being deleted.", 409);
    }

    const created = await repository.insertExportRequest(client, userId);
    const generatedAt = new Date();
    const data = await repository.collectExportData(client, userId, created.id);
    const document = buildExportDocument(data, generatedAt);
    const completed = await repository.completeExportRequest(
      client,
      created.id,
      userId,
      document as unknown as Record<string, unknown>,
    );

    await writeAudit(client, {
      actorUserId: userId,
      action: "account.export_generated",
      entityType: "data_request",
      entityId: created.id,
      metadata: {
        version: EXPORT_VERSION,
        truncatedSections: data.truncatedSections,
      },
    });

    if (account.email) {
      const link = settingsUrl();
      await queueEmail(client, {
        to: account.email,
        subject: "Your Zonbify data export is ready",
        text: `Your data export is ready in Zonbify Settings. Download it from ${link}`,
        html: `<p>Your data export is ready in Zonbify Settings.</p><p><a href="${link}">Open Settings and download your export</a></p>`,
        template: "account_export_ready",
        userId,
        idempotencyKey: `export-ready-${created.id}`,
      });
    }

    return {
      request: completed ?? created,
      document,
    };
  });
}

export async function getLatestExport(userId: string): Promise<ExportResult> {
  const row = await repository.findLatestCompletedExport(userId);
  if (!row) {
    throw new NotFoundError("No completed export found. Create one from Settings.");
  }
  return {
    request: row.request,
    document: row.document as unknown as ExportDocument,
  };
}

export async function listDataRequests(userId: string): Promise<PublicDataRequest[]> {
  return repository.listDataRequests(userId);
}

export async function requestDeletion(
  userId: string,
  rawInput: unknown,
): Promise<DeletionRequestResult> {
  const parsed = deletionRequestBodySchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`deletion:request:${userId}`, RATE_LIMIT_POLICIES.deletionRequest);

  const token = generateConfirmationToken();
  const tokenHash = hashToken(token);

  try {
    return await withTransaction(async (client) => {
      const account = await repository.findAccountForRights(client, userId, true);
      if (!account) throw new NotFoundError("Account not found.");
      if (account.deletedAt || account.anonymizedAt) {
        throw new AppError(
          "ACCOUNT_DELETED",
          "This account has already been scheduled for deletion.",
          409,
        );
      }

      const existing = await repository.findLatestOpenDeletionForUpdate(client, userId);
      if (existing) {
        throw new AppError(
          "DELETION_ALREADY_OPEN",
          "You already have an open deletion request. Confirm or cancel it in Settings.",
          409,
        );
      }

      const request = await repository.insertDeletionRequest(client, userId, tokenHash);

      await writeAudit(client, {
        actorUserId: userId,
        action: "account.deletion_requested",
        entityType: "data_request",
        entityId: request.id,
        metadata: { coolingPeriodDays: DELETION_COOLING_PERIOD_DAYS },
      });

      if (account.email) {
        const link = settingsUrl();
        await queueEmail(client, {
          to: account.email,
          subject: "Confirm your Zonbify account deletion request",
          text: `We received a request to delete your Zonbify account. Return to Settings to confirm: ${link}. The confirmation token is shown only in the app.`,
          html: `<p>We received a request to delete your Zonbify account.</p><p>Return to <a href="${link}">Settings</a> to confirm the request. The confirmation token is shown only in the app.</p>`,
          template: "account_deletion_requested",
          userId,
          idempotencyKey: `deletion-requested-${request.id}`,
        });
      }

      return { request, confirmationToken: token };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        "DELETION_ALREADY_OPEN",
        "You already have an open deletion request. Confirm or cancel it in Settings.",
        409,
      );
    }
    throw error;
  }
}

export async function confirmDeletion(
  userId: string,
  rawInput: unknown,
): Promise<{ request: PublicDataRequest }> {
  const parsed = confirmDeletionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`deletion:confirm:${userId}`, RATE_LIMIT_POLICIES.deletionRequest);

  return withTransaction(async (client) => {
    const request = await repository.lockDeletionRequestForUser(
      client,
      parsed.data.requestId,
      userId,
    );
    if (!request) throw new NotFoundError("Deletion request not found.");

    if (request.status === "pending_confirmation") {
      if (!tokensMatch(parsed.data.token, request.confirmationTokenHash)) {
        throw new AppError("INVALID_CONFIRMATION", "That confirmation token is invalid.", 422, {
          token: ["That confirmation token is invalid."],
        });
      }

      const updated = await repository.confirmDeletionSchedule(
        client,
        request.id,
        userId,
        DELETION_COOLING_PERIOD_DAYS,
      );
      if (!updated) {
        throw new AppError(
          "DELETION_NOT_CONFIRMABLE",
          "This deletion request can no longer be confirmed.",
          409,
        );
      }

      await writeAudit(client, {
        actorUserId: userId,
        action: "account.deletion_confirmed",
        entityType: "data_request",
        entityId: request.id,
        metadata: {
          scheduledFor: updated.scheduledFor,
          coolingPeriodDays: DELETION_COOLING_PERIOD_DAYS,
        },
      });

      const account = await repository.findAccountForRights(client, userId);
      if (account?.email) {
        const link = settingsUrl();
        const when = updated.scheduledFor
          ? new Date(updated.scheduledFor).toUTCString()
          : `after ${DELETION_COOLING_PERIOD_DAYS} days`;
        await queueEmail(client, {
          to: account.email,
          subject: "Your Zonbify account deletion is scheduled",
          text: `Your account deletion is scheduled for ${when}. You can cancel it in Settings until processing starts: ${link}`,
          html: `<p>Your account deletion is scheduled for ${when}.</p><p>You can <a href="${link}">cancel it in Settings</a> until processing starts.</p>`,
          template: "account_deletion_scheduled",
          userId,
          idempotencyKey: `deletion-scheduled-${request.id}`,
        });
      }

      return { request: updated };
    }

    if (request.status === "scheduled") {
      if (!tokensMatch(parsed.data.token, request.confirmationTokenHash)) {
        throw new AppError("INVALID_CONFIRMATION", "That confirmation token is invalid.", 422, {
          token: ["That confirmation token is invalid."],
        });
      }
      return { request: publicFromLocked(request) };
    }

    throw new AppError(
      "DELETION_NOT_CONFIRMABLE",
      "This deletion request can no longer be confirmed.",
      409,
    );
  });
}

export async function cancelDeletion(userId: string): Promise<{ request: PublicDataRequest }> {
  await enforceRateLimit(`deletion:cancel:${userId}`, RATE_LIMIT_POLICIES.deletionRequest);

  return withTransaction(async (client) => {
    const request = await repository.findLatestOpenDeletionForUpdate(client, userId);
    if (!request) throw new NotFoundError("No open deletion request found.");
    if (request.status === "processing") {
      throw new AppError(
        "DELETION_PROCESSING",
        "Deletion is already being processed and can no longer be cancelled.",
        409,
      );
    }
    if (request.status !== "pending_confirmation" && request.status !== "scheduled") {
      throw new AppError(
        "DELETION_NOT_CANCELLABLE",
        "This deletion request cannot be cancelled.",
        409,
      );
    }

    const updated = await repository.cancelDeletionRequest(client, request.id, userId);
    if (!updated) {
      throw new AppError(
        "DELETION_NOT_CANCELLABLE",
        "This deletion request cannot be cancelled.",
        409,
      );
    }

    await writeAudit(client, {
      actorUserId: userId,
      action: "account.deletion_cancelled",
      entityType: "data_request",
      entityId: request.id,
      metadata: { previousStatus: request.status },
    });

    const account = await repository.findAccountForRights(client, userId);
    if (account?.email) {
      await queueEmail(client, {
        to: account.email,
        subject: "Your Zonbify account deletion was cancelled",
        text: "Your scheduled Zonbify account deletion was cancelled. Your account remains active.",
        html: "<p>Your scheduled Zonbify account deletion was cancelled. Your account remains active.</p>",
        template: "account_deletion_cancelled",
        userId,
        idempotencyKey: `deletion-cancelled-${request.id}`,
      });
    }

    return { request: updated };
  });
}

export async function resetLocation(userId: string): Promise<{ savedPlacesRemoved: number }> {
  await enforceRateLimit(`location:reset:${userId}`, RATE_LIMIT_POLICIES.locationUpdate);

  return withTransaction(async (client) => {
    const result = await repository.resetLocationPreferences(client, userId);
    await writeAudit(client, {
      actorUserId: userId,
      action: "location.reset",
      entityType: "user",
      entityId: userId,
      metadata: { savedPlacesRemoved: result.savedPlacesRemoved },
    });
    return result;
  });
}

async function processDeletionInTransaction(
  requestId: string,
  expectedUserId: string,
  now: Date,
): Promise<"completed" | "skipped"> {
  return withTransaction(async (client) => {
    const request = await repository.lockDeletionRequestById(client, requestId);
    if (!request) return "skipped";
    if (request.requestType !== "deletion") return "skipped";
    if (request.userId !== expectedUserId) {
      throw new AppError("DELETION_USER_MISMATCH", "Deletion request ownership mismatch.", 409);
    }
    if (request.status === "completed") return "skipped";
    if (request.status !== "scheduled" && request.status !== "processing") return "skipped";
    if (request.status === "scheduled") {
      if (!request.scheduledFor) return "skipped";
      if (new Date(request.scheduledFor).getTime() > now.getTime()) return "skipped";
    }

    const account = await repository.findAccountForRights(client, request.userId, true);
    if (!account) {
      throw new AppError("ACCOUNT_NOT_FOUND", "Account not found for deletion request.", 404);
    }

    await repository.markDeletionProcessing(client, request.id, now);
    const summary = await repository.anonymizeUserAccount(client, request.userId, now);
    const result = {
      processedAt: now.toISOString(),
      deletionRequestId: request.id,
      alreadyAnonymized: Boolean(account.anonymizedAt),
      removed: summary.removed,
      anonymized: summary.anonymized,
    };
    const completed = await repository.completeDeletionRequest(
      client,
      request.id,
      request.userId,
      result,
    );
    if (!completed) throw new Error("Failed to complete deletion request");

    await writeAudit(client, {
      actorUserId: null,
      action: "account.deletion_processed",
      entityType: "data_request",
      entityId: request.id,
      metadata: {
        userId: request.userId,
        alreadyAnonymized: Boolean(account.anonymizedAt),
        removed: summary.removed,
      },
    });

    return "completed";
  });
}

function processingErrorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) return error.message || error.name;
  return "Unknown deletion processing error";
}

async function markDeletionFailed(
  requestId: string,
  expectedUserId: string,
  message: string,
): Promise<void> {
  try {
    await withTransaction(async (client) => {
      const request = await repository.lockDeletionRequestById(client, requestId);
      if (!request) return;
      if (request.userId !== expectedUserId) return;
      if (request.status !== "scheduled" && request.status !== "processing") return;
      const failed = await repository.failDeletionRequest(
        client,
        request.id,
        request.userId,
        message,
      );
      if (failed) {
        await writeAudit(client, {
          actorUserId: null,
          action: "account.deletion_failed",
          entityType: "data_request",
          entityId: request.id,
          metadata: { userId: request.userId, error: message.slice(0, 300) },
        });
      }
    });
  } catch (error) {
    const code = error instanceof Error ? error.name : "unknown";
    logEvent("error", "rights.deletion_failed", { errorName: code });
  }
}

export async function processDueDataRequests(
  now: Date = new Date(),
  limit = 20,
): Promise<ProcessDueDataRequestsResult> {
  const due = await repository.listDueDeletionRequests(now, limit);
  const results: DeletionProcessingEntry[] = [];
  let completed = 0;
  let failed = 0;
  let skipped = 0;

  for (const item of due) {
    try {
      const status = await processDeletionInTransaction(item.id, item.userId, now);
      if (status === "completed") completed += 1;
      else skipped += 1;
      results.push({ requestId: item.id, status });
    } catch (error) {
      const message = processingErrorMessage(error);
      await markDeletionFailed(item.id, item.userId, message);
      failed += 1;
      results.push({ requestId: item.id, status: "failed", error: message.slice(0, 300) });
    }
  }

  return {
    processed: completed + failed,
    completed,
    failed,
    skipped,
    results,
  };
}
