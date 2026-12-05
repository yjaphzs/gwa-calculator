import { describe, expect, it } from "vitest";

import { cleanEmail, cleanText, typingDecimal, typingDigits, typingText } from "@/lib/sanitize";

describe("typingText", () => {
  it("keeps punctuation, accents and emoji", () => {
    expect(typingText("Señor's Math (II) 🎉!", 50)).toBe("Señor's Math (II) 🎉!");
  });

  it("strips control, zero-width and bidi characters, and angle brackets", () => {
    expect(typingText("a​b‌c﻿d", 50)).toBe("abcd");
    expect(typingText("‮evil‬⁦x⁩", 50)).toBe("evilx");
    expect(typingText("<b>bold</b>", 50)).toBe("bbold/b");
    expect(typingText("a\u0000b\u007Fc\u0085d", 50)).toBe("abcd");
  });

  it("turns tabs and line breaks into spaces", () => {
    expect(typingText("one\ttwo\nthree", 50)).toBe("one two three");
  });

  it("keeps a zero-width joiner only inside an emoji", () => {
    const family = "👨‍👩‍👧";
    const rainbow = "🏳️‍🌈";
    const coder = "👩🏽‍💻";
    expect(typingText(family, 50)).toBe(family);
    expect(typingText(rainbow, 50)).toBe(rainbow);
    expect(typingText(coder, 50)).toBe(coder);
    expect(typingText("a‍b", 50)).toBe("ab");
    expect(typingText("🎉‍x", 50)).toBe("🎉x");
  });

  it("doesn't trim, so a space can be typed", () => {
    expect(typingText("Calculus ", 50)).toBe("Calculus ");
  });

  it("caps by code points without splitting an emoji", () => {
    expect(typingText("abcdef", 3)).toBe("abc");
    expect(typingText("ab😀😀", 3)).toBe("ab😀");
  });
});

describe("cleanText", () => {
  it("collapses whitespace and trims", () => {
    expect(cleanText("  Block   A \n Squad  ", 50)).toBe("Block A Squad");
    expect(cleanText("a  b", 50)).toBe("a b");
  });

  it("strips what typingText strips", () => {
    expect(cleanText(" <script>x​</script> ", 50)).toBe("scriptx/script");
  });

  it("caps after cleaning and never ends on a space", () => {
    expect(cleanText("ab    cd", 3)).toBe("ab");
    expect(cleanText("x".repeat(200), 120)).toHaveLength(120);
  });

  it("returns an empty string for blank input", () => {
    expect(cleanText(" ​\t ", 10)).toBe("");
  });
});

describe("typingDigits", () => {
  it("keeps digits only, capped", () => {
    expect(typingDigits("1e5", 2)).toBe("15");
    expect(typingDigits("--1", 2)).toBe("1");
    expect(typingDigits("1.2.3", 3)).toBe("123");
    expect(typingDigits("abc", 2)).toBe("");
    expect(typingDigits("123", 2)).toBe("12");
  });
});

describe("typingDecimal", () => {
  const money = { decimals: 2, intDigits: 9 };

  it("keeps the first point and caps the decimals", () => {
    expect(typingDecimal("₱1,234.567", money)).toBe("1234.56");
    expect(typingDecimal("1.2.3", money)).toBe("1.23");
    expect(typingDecimal("1.", money)).toBe("1.");
    expect(typingDecimal(".5", money)).toBe(".5");
  });

  it("blocks exponents, signs and letters", () => {
    expect(typingDecimal("1e5", money)).toBe("15");
    expect(typingDecimal("--1", money)).toBe("1");
    expect(typingDecimal("abc", money)).toBe("");
  });

  it("caps the whole-number digits", () => {
    expect(typingDecimal("12345678901.5", money)).toBe("123456789.5");
  });

  it("drops the point when no decimals are allowed", () => {
    expect(typingDecimal("12.5", { decimals: 0, intDigits: 3 })).toBe("12");
  });
});

describe("cleanEmail", () => {
  it("trims and lowercases", () => {
    expect(cleanEmail("  Jan@Example.COM ")).toBe("jan@example.com");
  });
});
