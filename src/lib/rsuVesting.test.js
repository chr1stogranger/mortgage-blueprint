import { describe, it, expect } from "vitest";
import { rsuCheck, rsuTag, rsuYearsLabel } from "./rsuVesting.js";

describe("RSU vesting questions", () => {
  it("says nothing until how it vests is picked", () => {
    expect(rsuCheck({})).toBeNull();
    expect(rsuCheck({ rsuYearsLeft: 2 })).toBeNull();
  });
  it("time-based under 3 years warns (Fannie one-time grant rule)", () => {
    const c = rsuCheck({ rsuVest: "time", rsuYearsLeft: 2 });
    expect(c.tone).toBe("warn");
    expect(c.text).toMatch(/3 years/);
  });
  it("time-based 3 or more years meets it", () => {
    expect(rsuCheck({ rsuVest: "time", rsuYearsLeft: 3 }).tone).toBe("ok");
    expect(rsuCheck({ rsuVest: "time", rsuYearsLeft: 4 }).tone).toBe("ok");
  });
  it("time-based with no years asks for them", () => {
    expect(rsuCheck({ rsuVest: "time" }).tone).toBe("info");
  });
  it("performance-based talks history, not continuance", () => {
    expect(rsuCheck({ rsuVest: "performance", rsuYearsLeft: 1 }).text).toMatch(/2 years of history/);
  });
  it("tags the employer row", () => {
    expect(rsuTag({ rsuVest: "time", rsuYearsLeft: 4 })).toBe("time-based · 4+ yrs left");
    expect(rsuTag({})).toBe("");
    expect(rsuYearsLabel(1)).toBe("1 yr");
  });
});
