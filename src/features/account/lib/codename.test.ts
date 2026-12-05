import { describe, expect, it } from "vitest";

import { CODENAME_RE, typingCodename } from "@/features/account/lib/codename";

describe("typingCodename", () => {
  it("lowercases and keeps only letters, digits and underscores", () => {
    expect(typingCodename("Silent Scholar!")).toBe("silentscholar");
    expect(typingCodename("cool-guy_99")).toBe("coolguy_99");
    expect(typingCodename("ñame<b>")).toBe("ameb");
  });

  it("caps at 20 characters", () => {
    expect(typingCodename("a".repeat(25))).toHaveLength(20);
  });

  it("produces what the server's pattern accepts once long enough", () => {
    expect(CODENAME_RE.test(typingCodename("Top_Student 2026"))).toBe(true);
    expect(CODENAME_RE.test(typingCodename("ab"))).toBe(false);
  });
});
