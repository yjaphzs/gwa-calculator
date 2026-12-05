import { describe, expect, it } from "vitest";

import { emailField, newPasswordField } from "@/features/auth/lib/auth-schemas";

describe("emailField", () => {
  it("trims and lowercases", () => {
    expect(emailField.parse("  Jan@Example.COM ")).toBe("jan@example.com");
  });

  it("rejects blank, malformed and overlong emails", () => {
    expect(emailField.safeParse("   ").error?.issues[0].message).toBe("Email is required.");
    expect(emailField.safeParse("not-an-email").success).toBe(false);
    const long = `${"a".repeat(64)}@${"b".repeat(186)}.com`;
    expect(long.length).toBeGreaterThan(254);
    expect(emailField.safeParse(long).success).toBe(false);
  });
});

describe("newPasswordField", () => {
  it("needs 6 to 128 characters", () => {
    expect(newPasswordField.safeParse("12345").success).toBe(false);
    expect(newPasswordField.safeParse("123456").success).toBe(true);
    expect(newPasswordField.safeParse("x".repeat(128)).success).toBe(true);
    expect(newPasswordField.safeParse("x".repeat(129)).success).toBe(false);
  });
});
