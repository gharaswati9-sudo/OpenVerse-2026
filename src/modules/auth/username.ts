import { RESERVED_USERNAMES, USERNAME_REGEX } from "@/modules/users/schema";

function baseFrom(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
}

export function suggestUsername(name?: string | null, email?: string | null): string {
  const fromName = name ? baseFrom(name) : "";
  const fromEmail = email ? baseFrom(email.split("@")[0] ?? "") : "";
  let base = fromName || fromEmail || "member";
  if (base.length < 3) {
    base = `${base}_member`.slice(0, 24);
  }
  if (RESERVED_USERNAMES.has(base)) {
    base = `${base}_1`;
  }
  base = base.slice(0, 26);
  if (!USERNAME_REGEX.test(base)) {
    base = "member";
  }
  const suffix = Math.floor(100 + Math.random() * 900).toString();
  const candidate = `${base}_${suffix}`.slice(0, 30);
  return USERNAME_REGEX.test(candidate) && !RESERVED_USERNAMES.has(candidate)
    ? candidate
    : "member_123";
}
