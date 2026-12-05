import { describe, expect, it } from "vitest";

import { readJsonFile } from "@/features/transfer/lib/file-io";

describe("readJsonFile", () => {
  it("parses a backup", async () => {
    await expect(readJsonFile(new File(['{"subjects":[]}'], "backup.json"))).resolves.toEqual({ subjects: [] });
  });

  it("refuses files over 5 MB before reading them", async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.json");
    await expect(readJsonFile(big)).rejects.toThrow("too large");
  });

  it("explains a file that isn't JSON", async () => {
    await expect(readJsonFile(new File(["not json"], "x.json"))).rejects.toThrow("isn't a valid backup");
  });
});
