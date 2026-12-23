import "server-only";
import { Resend } from "resend";
import { env } from "@/lib/env";
import { logEvent } from "@/lib/observability";

export interface TransactionalEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
}

export interface TransactionalEmailResult {
  status: "sent" | "skipped" | "failed";
  providerId?: string;
  error?: string;
}

function safeErrorMessage(value: unknown): string {
  if (value instanceof Error && value.message) {
    return value.message.replace(/\s+/g, " ").trim().slice(0, 500);
  }
  return "Email provider request failed.";
}

/**
 * Sends a single transactional email through Resend. Missing provider
 * configuration is a safe skip; provider errors are returned, never thrown.
 */
export async function sendTransactionalEmail(
  input: TransactionalEmailInput,
): Promise<TransactionalEmailResult> {
  const apiKey = env.RESEND_API_KEY;
  const from = env.EMAIL_FROM;
  if (!apiKey || !from) {
    logEvent("warn", "email.skipped_not_configured");
    return { status: "skipped" };
  }
  if (!input.to || !input.subject || (!input.text && !input.html)) {
    return { status: "failed", error: "Email payload is incomplete." };
  }
  try {
    const resend = new Resend(apiKey);
    const payload = {
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
    };
    const response = await resend.emails.send(
      payload,
      input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined,
    );
    if (response.error || !response.data?.id) {
      const message = response.error?.message
        ? response.error.message.replace(/\s+/g, " ").trim().slice(0, 500)
        : "Email provider rejected the request.";
      logEvent("warn", "email.provider_rejected", {
        providerCode: response.error?.name ?? "unknown",
      });
      return { status: "failed", error: message };
    }
    return { status: "sent", providerId: response.data.id };
  } catch (error) {
    logEvent("error", "email.request_failed", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return { status: "failed", error: safeErrorMessage(error) };
  }
}
