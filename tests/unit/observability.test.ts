import { describe, expect, it, vi, afterEach } from "vitest";
import { logEvent } from "@/lib/observability/logger";
import {
  isSensitiveKey,
  redactText,
  sanitizeLogFields,
  scrubSentryEvent,
} from "@/lib/observability/scrub";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("observability redaction", () => {
  it("redacts emails, bearer tokens, credentials and key/value secrets", () => {
    expect(
      redactText(
        "Contact a@b.co with Bearer abc.def, https://user:pass@db.test/x?token=secret123&ok=1, token=abc123 and password=hunter2",
      ),
    ).toBe(
      "Contact [redacted-email] with Bearer [redacted], https://[redacted]@db.test/x?token=[redacted]&ok=1, token=[redacted] and password=[redacted]",
    );
  });

  it("keeps ordinary text and truncates long messages", () => {
    expect(redactText("  Zone   created  ")).toBe("Zone created");
    expect(redactText("x".repeat(400)).length).toBe(300);
  });

  it("detects sensitive field names without matching ordinary words like latency", () => {
    expect(isSensitiveKey("password")).toBe(true);
    expect(isSensitiveKey("accessToken")).toBe(true);
    expect(isSensitiveKey("userEmail")).toBe(true);
    expect(isSensitiveKey("latitude")).toBe(true);
    expect(isSensitiveKey("latencyMs")).toBe(false);
    expect(isSensitiveKey("requestId")).toBe(false);
  });

  it("sanitizes nested log fields and error objects", () => {
    const sanitized = sanitizeLogFields({
      requestId: "req-1",
      email: "person@example.com",
      nested: { secret: "s3cret", code: "ZONE_FULL", note: "ok person@example.com" },
      error: new Error("private database detail"),
    });
    expect(sanitized.requestId).toBe("req-1");
    expect(sanitized.email).toBe("[redacted]");
    expect(sanitized.nested).toEqual({
      secret: "[redacted]",
      code: "ZONE_FULL",
      note: "ok [redacted-email]",
    });
    expect(sanitized.error).toEqual({ name: "Error" });
  });

  it("scrubs Sentry events of request, user, extra and breadcrumb data", () => {
    const event = {
      message: "Failed for person@example.com",
      request: { cookies: "sid=secret", headers: { authorization: "Bearer abc" } },
      user: { email: "person@example.com", ip_address: "127.0.0.1" },
      extra: { location: "12.34,56.78" },
      breadcrumbs: [{ message: "clicked" }],
      server_name: "host-1",
      contexts: { trace: { trace_id: "t1" }, device: { name: "phone" } },
      tags: { requestId: "req-1", email: "person@example.com" },
      exception: { values: [{ value: "token=abc123 person@example.com" }] },
    };
    const scrubbed = scrubSentryEvent(event);
    expect(scrubbed.request).toBeUndefined();
    expect(scrubbed.user).toBeUndefined();
    expect(scrubbed.extra).toBeUndefined();
    expect(scrubbed.breadcrumbs).toBeUndefined();
    expect(scrubbed.server_name).toBeUndefined();
    expect(scrubbed.message).toBe("Failed for [redacted-email]");
    expect(scrubbed.contexts).toEqual({ trace: { trace_id: "t1" } });
    expect(scrubbed.tags).toEqual({ requestId: "req-1", email: "[redacted]" });
    expect(scrubbed.exception?.values?.[0]?.value).toBe("token=[redacted] [redacted-email]");
  });

  it("writes structured JSON log lines at the right console level", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logEvent("error", "api.unhandled_error", { requestId: "req-1", token: "abc" });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(String(errorSpy.mock.calls[0]?.[0]));
    expect(parsed.level).toBe("error");
    expect(parsed.event).toBe("api.unhandled_error");
    expect(parsed.requestId).toBe("req-1");
    expect(parsed.token).toBe("[redacted]");
    expect(typeof parsed.timestamp).toBe("string");
  });
});
