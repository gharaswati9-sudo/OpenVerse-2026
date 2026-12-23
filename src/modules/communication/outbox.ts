import "server-only";
import { sendTransactionalEmail } from "@/lib/email";
import { logEvent } from "@/lib/observability";
import { outboxEmailPayloadSchema } from "@/modules/communication/schema";
import type { OutboxRunResult } from "@/modules/communication/types";
import * as repository from "@/modules/communication/repository";

const MAX_ATTEMPTS = 5;
const MAX_EMAILS_PER_RUN = 20;
const DEFAULT_BATCH_SIZE = 20;

function safeText(value: unknown, fallback: string): string {
  const raw = value instanceof Error ? value.message : typeof value === "string" ? value : fallback;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  return (cleaned || fallback).slice(0, 1000);
}

function backoffSeconds(attempts: number): number {
  return Math.min(3600, 60 * 2 ** Math.max(0, attempts - 1));
}

/**
 * Claims and processes a bounded batch from job_outbox. Email sending happens
 * outside any database transaction; each job result is persisted separately.
 */
export async function processOutbox(
  options: { batchSize?: number } = {},
): Promise<OutboxRunResult> {
  const requested = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const batchSize = Math.min(Math.max(Math.trunc(requested), 1), 50);
  const jobs = await repository.claimOutboxJobs(batchSize);
  const result: OutboxRunResult = { processed: 0, sent: 0, skipped: 0, failed: 0 };
  let emailAttempts = 0;

  for (const job of jobs) {
    if (job.type === "email" && emailAttempts >= MAX_EMAILS_PER_RUN) {
      await repository.requeueOutboxJob(job.id);
      continue;
    }
    result.processed += 1;
    try {
      if (job.type !== "email") {
        await repository.failOutboxAttempt({
          jobId: job.id,
          error: `Unsupported job type: ${job.type.slice(0, 60)}`,
          retry: false,
          delaySeconds: 0,
        });
        result.failed += 1;
        continue;
      }

      const parsed = outboxEmailPayloadSchema.safeParse(job.payload);
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message ?? "Invalid email payload.";
        await repository.failOutboxAttempt({
          jobId: job.id,
          error: `Invalid email payload: ${message}`.slice(0, 1000),
          retry: false,
          delaySeconds: 0,
        });
        result.failed += 1;
        continue;
      }
      const payload = parsed.data;
      const idempotencyKey = payload.idempotencyKey ?? `outbox:${job.id}`;

      if (payload.userId) {
        const preferences = await repository.getNotificationPreferences(payload.userId);
        if (!preferences.email) {
          await repository.upsertEmailDelivery({
            outboxId: job.id,
            userId: payload.userId,
            toEmail: payload.to,
            template: payload.template,
            status: "skipped",
            providerId: null,
            error: "Email notifications disabled.",
            idempotencyKey,
          });
          await repository.markOutboxDone(job.id);
          result.skipped += 1;
          continue;
        }
      }

      const existing = await repository.findEmailDelivery(idempotencyKey);
      if (existing && (existing.status === "sent" || existing.status === "skipped")) {
        await repository.markOutboxDone(job.id);
        result.skipped += 1;
        continue;
      }

      emailAttempts += 1;
      const emailResult = await sendTransactionalEmail({
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        idempotencyKey,
      });

      if (emailResult.status === "sent" || emailResult.status === "skipped") {
        await repository.upsertEmailDelivery({
          outboxId: job.id,
          userId: payload.userId ?? null,
          toEmail: payload.to,
          template: payload.template,
          status: emailResult.status,
          providerId: emailResult.providerId ?? null,
          error: null,
          idempotencyKey,
        });
        await repository.markOutboxDone(job.id);
        if (emailResult.status === "sent") result.sent += 1;
        else result.skipped += 1;
        continue;
      }

      const failure = safeText(emailResult.error, "Email provider request failed.");
      await repository.upsertEmailDelivery({
        outboxId: job.id,
        userId: payload.userId ?? null,
        toEmail: payload.to,
        template: payload.template,
        status: "failed",
        providerId: null,
        error: failure,
        idempotencyKey,
      });
      const attempts = job.attempts + 1;
      const retry = attempts < MAX_ATTEMPTS;
      await repository.failOutboxAttempt({
        jobId: job.id,
        error: failure,
        retry,
        delaySeconds: backoffSeconds(attempts),
      });
      logEvent("warn", "outbox.email_failed", { jobId: job.id, attempts, retry });
      result.failed += 1;
    } catch (error) {
      const message = safeText(error, "Outbox job failed.");
      logEvent("error", "outbox.job_failed", {
        jobId: job.id,
        jobType: job.type.slice(0, 60),
        errorName: error instanceof Error ? error.name : "unknown",
      });
      try {
        await repository.failOutboxAttempt({
          jobId: job.id,
          error: message,
          retry: true,
          delaySeconds: 60,
        });
      } catch {
        // Leave the row for the stale-processing reclaim path.
      }
      result.failed += 1;
    }
  }

  return result;
}
