import { describe, expect, it } from "vitest";
import { suggestUsername } from "@/modules/auth/username";
import { RESERVED_USERNAMES, USERNAME_REGEX } from "@/modules/users/schema";

describe("suggestUsername", () => {
  it("builds a valid handle from a name", () => {
    const username = suggestUsername("Asha Rao", "asha@example.com");
    expect(USERNAME_REGEX.test(username)).toBe(true);
    expect(RESERVED_USERNAMES.has(username)).toBe(false);
    expect(username.startsWith("asha_rao_")).toBe(true);
  });

  it("handles accents and symbols", () => {
    const username = suggestUsername("Zoë O'Brien!", null);
    expect(USERNAME_REGEX.test(username)).toBe(true);
    expect(username.startsWith("zoe_o_brien")).toBe(true);
  });

  it("falls back to email, then a generic member handle", () => {
    expect(USERNAME_REGEX.test(suggestUsername(null, "hello@example.com"))).toBe(true);
    const fallback = suggestUsername("", "");
    expect(USERNAME_REGEX.test(fallback)).toBe(true);
  });

  it("never returns a reserved name", () => {
    const username = suggestUsername("admin", "admin@example.com");
    expect(RESERVED_USERNAMES.has(username)).toBe(false);
    expect(USERNAME_REGEX.test(username)).toBe(true);
  });

  it("stays within the 30 character limit for long names", () => {
    const username = suggestUsername("a".repeat(100), "long@example.com");
    expect(username.length).toBeLessThanOrEqual(30);
    expect(USERNAME_REGEX.test(username)).toBe(true);
  });
});
