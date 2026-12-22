import { describe, expect, it } from "vitest";
import {
  linkSchema,
  onboardingSchema,
  privacyUpdateSchema,
  profileUpdateSchema,
  skillsSchema,
  usernameChangeSchema,
  usernameSchema,
} from "@/modules/users/schema";

describe("username validation", () => {
  it("normalises whitespace and case", () => {
    expect(usernameSchema.parse("  Maker_One ")).toBe("maker_one");
  });

  it.each(["ab", "has space", "hello-world", "user@mail", "a".repeat(31)])(
    "rejects invalid username %s",
    (value) => {
      expect(usernameSchema.safeParse(value).success).toBe(false);
    },
  );

  it("rejects reserved handles", () => {
    expect(usernameSchema.safeParse("admin").success).toBe(false);
    expect(usernameSchema.safeParse("api").success).toBe(false);
    expect(usernameSchema.safeParse("signin").success).toBe(false);
  });

  it("accepts valid handles", () => {
    expect(usernameSchema.parse("maker_2026")).toBe("maker_2026");
  });
});

describe("onboarding validation", () => {
  const valid = {
    displayName: "Asha Rao",
    username: "asha_rao",
    ageConfirmed: "on",
    cityLabel: "",
    interests: ["Design", "Community"],
    skills: [{ name: "UI design", level: "beginner" }],
  };

  it("accepts required fields with empty optional city", () => {
    const parsed = onboardingSchema.parse(valid);
    expect(parsed.cityLabel).toBeUndefined();
    expect(parsed.ageConfirmed).toBe(true);
    expect(parsed.interests).toHaveLength(2);
  });

  it("requires 18+ confirmation", () => {
    expect(onboardingSchema.safeParse({ ...valid, ageConfirmed: false }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, ageConfirmed: undefined }).success).toBe(false);
  });

  it("rejects duplicate interests and skills", () => {
    expect(onboardingSchema.safeParse({ ...valid, interests: ["Music", "music"] }).success).toBe(
      false,
    );
    expect(
      onboardingSchema.safeParse({
        ...valid,
        skills: [
          { name: "Design", level: "learning" },
          { name: "design", level: "advanced" },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects too many interests or invalid skill levels", () => {
    expect(
      onboardingSchema.safeParse({
        ...valid,
        interests: Array.from({ length: 13 }, (_, i) => `Interest ${i}`),
      }).success,
    ).toBe(false);
    expect(skillsSchema.safeParse([{ name: "Design", level: "expert" }]).success).toBe(false);
  });

  it("rejects overlong bio and display names", () => {
    expect(
      profileUpdateSchema.safeParse({
        displayName: "A",
        bio: "x".repeat(281),
        interests: [],
        skills: [],
        links: [],
      }).success,
    ).toBe(false);
  });
});

describe("links validation", () => {
  it("accepts http(s) links", () => {
    expect(linkSchema.safeParse({ label: "Site", url: "https://example.com" }).success).toBe(true);
    expect(linkSchema.safeParse({ label: "Site", url: "http://example.com" }).success).toBe(true);
  });

  it.each(["javascript:alert(1)", "data:text/html,hi", "ftp://example.com", "not-a-url"])(
    "rejects unsafe or invalid link %s",
    (url) => {
      expect(linkSchema.safeParse({ label: "Site", url }).success).toBe(false);
    },
  );
});

describe("privacy update validation", () => {
  it("only allows the three documented visibility values", () => {
    expect(privacyUpdateSchema.safeParse({ bio: "public" }).success).toBe(true);
    expect(privacyUpdateSchema.safeParse({ bio: "connections" }).success).toBe(false);
    expect(privacyUpdateSchema.safeParse({ city_label: "private" }).success).toBe(true);
  });
});

describe("username change validation", () => {
  it("validates the username field", () => {
    expect(usernameChangeSchema.safeParse({ username: "new_name" }).success).toBe(true);
    expect(usernameChangeSchema.safeParse({ username: "x" }).success).toBe(false);
  });
});
