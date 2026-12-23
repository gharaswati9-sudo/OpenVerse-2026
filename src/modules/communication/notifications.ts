import "server-only";
import type { PoolClient } from "pg";
import { env } from "@/lib/env";
import * as repository from "@/modules/communication/repository";
import type { NotificationType } from "@/modules/communication/policy";
import { enqueueOutbox } from "@/modules/shared/events";

export interface EnqueueEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
  template?: string;
  userId?: string;
  idempotencyKey?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function absoluteLink(linkPath: string | null | undefined): string {
  const base = env.APP_URL.replace(/\/+$/, "");
  if (!linkPath) return base;
  return `${base}${linkPath.startsWith("/") ? linkPath : `/${linkPath}`}`;
}

function buildEmailContent(input: { title: string; body: string; linkPath?: string | null }): {
  subject: string;
  text: string;
  html: string;
} {
  const url = absoluteLink(input.linkPath);
  return {
    subject: input.title.slice(0, 200),
    text: `${input.body}\n\nOpen Zonbify: ${url}`,
    html: `<p>${escapeHtml(input.body).replaceAll("\n", "<br />")}</p><p><a href="${escapeHtml(url)}">Open Zonbify</a></p>`,
  };
}

/** Queues a transactional email in job_outbox. Never sends inside the caller's transaction. */
export async function enqueueEmail(client: PoolClient, payload: EnqueueEmailInput): Promise<void> {
  const data: Record<string, unknown> = {
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    template: payload.template ?? "notification",
  };
  if (payload.html) data.html = payload.html;
  if (payload.userId) data.userId = payload.userId;
  if (payload.idempotencyKey) data.idempotencyKey = payload.idempotencyKey;
  await enqueueOutbox(client, "email", data);
}

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath?: string | null;
  data?: Record<string, unknown>;
}

/**
 * Inserts an in-app notification only when the user has in-app notifications
 * enabled (default true when no preference row exists).
 */
export async function createNotification(
  client: PoolClient,
  input: CreateNotificationInput,
): Promise<string | null> {
  const target = await repository.findNotificationTargetWithClient(client, input.userId);
  if (!target || !target.inApp) return null;
  return repository.insertNotification(client, {
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    linkPath: input.linkPath ?? null,
    data: input.data,
  });
}

export interface NotifyUserInput extends CreateNotificationInput {
  email?: {
    subject?: string;
    text?: string;
    html?: string;
    template?: string;
    idempotencyKey?: string;
  };
}

export interface NotifyUserResult {
  notificationId: string | null;
  emailQueued: boolean;
}

/**
 * Preference-aware notification helper: persists the in-app row and/or queues a
 * transactional email job inside the caller's transaction. Nothing is sent here.
 */
export async function notifyUser(
  client: PoolClient,
  input: NotifyUserInput,
): Promise<NotifyUserResult> {
  const target = await repository.findNotificationTargetWithClient(client, input.userId);
  if (!target) return { notificationId: null, emailQueued: false };

  let notificationId: string | null = null;
  if (target.inApp) {
    notificationId = await repository.insertNotification(client, {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      linkPath: input.linkPath ?? null,
      data: input.data,
    });
  }

  let emailQueued = false;
  if (target.emailEnabled && target.email) {
    const generated = buildEmailContent({
      title: input.title,
      body: input.body,
      linkPath: input.linkPath,
    });
    await enqueueEmail(client, {
      to: target.email,
      subject: input.email?.subject ?? generated.subject,
      text: input.email?.text ?? generated.text,
      html: input.email?.html ?? generated.html,
      template: input.email?.template ?? "notification",
      userId: input.userId,
      idempotencyKey: input.email?.idempotencyKey,
    });
    emailQueued = true;
  }

  return { notificationId, emailQueued };
}

export interface NotifyZoneMembersInput {
  zoneId: string;
  excludeUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string;
  data?: Record<string, unknown>;
  email?: {
    subject?: string;
    template?: string;
  };
  limit?: number;
}

/**
 * Fans out a notification to Zone members (excluding the actor), respecting each
 * member's notification preferences. Capped so large Zones stay bounded.
 */
export async function notifyZoneMembers(
  client: PoolClient,
  input: NotifyZoneMembersInput,
): Promise<{ inApp: number; emailQueued: number }> {
  const limit = Math.min(Math.max(input.limit ?? 200, 1), 200);
  const targets = await repository.listZoneMemberNotificationTargets(
    client,
    input.zoneId,
    input.excludeUserId,
    limit,
  );
  let inApp = 0;
  let emailQueued = 0;
  const generated = buildEmailContent({
    title: input.email?.subject ?? input.title,
    body: input.body,
    linkPath: input.linkPath,
  });
  for (const target of targets) {
    if (target.inApp) {
      await repository.insertNotification(client, {
        userId: target.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        linkPath: input.linkPath,
        data: input.data,
      });
      inApp += 1;
    }
    if (target.emailEnabled && target.email) {
      await enqueueEmail(client, {
        to: target.email,
        subject: generated.subject,
        text: generated.text,
        html: generated.html,
        template: input.email?.template ?? "notification",
        userId: target.userId,
      });
      emailQueued += 1;
    }
  }
  return { inApp, emailQueued };
}
