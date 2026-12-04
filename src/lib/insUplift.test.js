import { describe, it, expect } from "vitest";
import { cleanUplift, upliftAmount, INS_UPLIFT_DEFAULT } from "./insUplift.js";

describe("insurance increase since the data year", () => {
  it("starts at 30% and keeps a typed percent in range", () => {
    expect(INS_UPLIFT_DEFAULT).toBe(30);
    expect(cleanUplift(null)).toBe(30);
    expect(cleanUplift("")).toBe(30);
    expect(cleanUplift("abc")).toBe(30);
    expect(cleanUplift("0")).toBe(0);
    expect(cleanUplift(45.4)).toBe(45);
    expect(cleanUplift(-5)).toBe(0);
    expect(cleanUplift(900)).toBe(150);
  });
  it("adds the percent to the reported average", () => {
    expect(upliftAmount(3163, 30)).toBe(4112);
    expect(upliftAmount(3163, 0)).toBe(3163);
    expect(upliftAmount(2000, 50)).toBe(3000);
  });
});
