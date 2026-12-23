// Pure redaction helpers shared by structured logging and error tracking.

const MAX_STRING = 300;
const MAX_ARRAY = 20;
const MAX_DEPTH = 3;

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const URL_CREDENTIALS_PATTERN = /(https?:\/\/)[^/\s:@]+:[^/\s@]+@/gi;
const KEY_VALUE_SECRET_PATTERN =
  /(^|[\s?&"'])((?:api[_-]?key|key|token|secret|password|signature|dsn)=)[^&\s"']+/gi;
const SENSITIVE_KEY_PATTERN =
  /(^|_)(password|passphrase|secret|token|authorization|cookie|api_key|apikey|dsn|email|phone|address|lat|latitude|lng|longitude|location|body|content|message|text|html|stack|query)(_|$)/;

export function redactText(value: string, maxLength = MAX_STRING): string {
  return value
    .replace(URL_CREDENTIALS_PATTERN, "$1[redacted]@")
    .replace(EMAIL_PATTERN, "[redacted-email]")
    .replace(BEARER_PATTERN, "Bearer [redacted]")
    .replace(KEY_VALUE_SECRET_PATTERN, "$1$2[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function isSensitiveKey(key: string): boolean {
  const normalized = key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/-/g, "_")
    .toLowerCase();
  return SENSITIVE_KEY_PATTERN.test(normalized);
}

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactText(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) return { name: value.name };
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === "object") {
    if (depth >= MAX_DEPTH) return "[truncated]";
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = isSensitiveKey(key) ? "[redacted]" : sanitizeValue(item, depth + 1);
    }
    return result;
  }
  return "[unserialisable]";
}

export function sanitizeLogFields(fields: Record<string, unknown>): Record<string, unknown> {
  return sanitizeValue(fields, 0) as Record<string, unknown>;
}

interface ScrubbableSentryEvent {
  request?: unknown;
  user?: unknown;
  extra?: unknown;
  breadcrumbs?: unknown;
  server_name?: string;
  message?: string;
  contexts?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  exception?: { values?: Array<{ value?: string }> };
}

/** Removes request/user data and redacts common secrets before telemetry leaves the app. */
export function scrubSentryEvent<T extends object>(event: T): T {
  const record = event as unknown as ScrubbableSentryEvent;
  delete record.request;
  delete record.user;
  delete record.extra;
  delete record.breadcrumbs;
  delete record.server_name;

  if (typeof record.message === "string") {
    record.message = redactText(record.message, 500);
  }

  if (record.contexts && typeof record.contexts === "object") {
    const trace = record.contexts.trace;
    record.contexts = trace ? { trace } : {};
  }

  if (record.tags && typeof record.tags === "object") {
    const tags: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record.tags)) {
      if (isSensitiveKey(key)) tags[key] = "[redacted]";
      else if (typeof value === "string") tags[key] = redactText(value, 120);
      else tags[key] = value;
    }
    record.tags = tags;
  }

  if (record.exception?.values) {
    for (const item of record.exception.values) {
      if (typeof item.value === "string") item.value = redactText(item.value, 500);
    }
  }

  return event;
}
