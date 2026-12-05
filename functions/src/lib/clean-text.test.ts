import { describe, expect, it } from "vitest";

import { cleanText } from "./clean-text";

describe("cleanText (server)", () => {
  it("collapses whitespace, trims, and drops invisible characters and angle brackets", () => {
    expect(cleanText("  College\tof ​Engineering <b> ")).toBe("College of Engineering b");
    expect(cleanText("‮evil")).toBe("evil");
  });

  it("keeps accents, punctuation and emoji, including joined ones", () => {
    expect(cleanText("Señor's (II) 👨‍👩‍👧")).toBe("Señor's (II) 👨‍👩‍👧");
  });

  it("caps by code points and never ends on a space", () => {
    expect(cleanText("ab cd", 3)).toBe("ab");
    expect(cleanText("😀😀😀", 2)).toBe("😀😀");
  });

  it("turns anything that isn't a string into an empty string", () => {
    expect(cleanText(42)).toBe("");
    expect(cleanText(null)).toBe("");
  });
});
