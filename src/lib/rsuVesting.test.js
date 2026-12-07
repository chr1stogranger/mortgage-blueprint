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
  it("a recurring time-based grant needs no future vesting shown", () => {
    const c = rsuCheck({ rsuVest: "time", rsuGrant: "recurring", rsuYearsLeft: 1 });
    expect(c.tone).toBe("ok");
    expect(c.label).toBe("RSU · recurring");
  });
  it("a one-time grant under 3 years warns without the recurring aside", () => {
    const c = rsuCheck({ rsuVest: "time", rsuGrant: "one-time", rsuYearsLeft: 2 });
    expect(c.tone).toBe("warn");
    expect(c.text).not.toMatch(/renews every year/);
  });
  it("tags the employer row", () => {
    expect(rsuTag({ rsuVest: "time", rsuYearsLeft: 4 })).toBe("time-based · 4+ yrs left");
    expect(rsuTag({ rsuVest: "time", rsuGrant: "one-time", rsuYearsLeft: 3 })).toBe("time-based · one-time · 3 yrs left");
    expect(rsuTag({})).toBe("");
    expect(rsuYearsLabel(1)).toBe("1 yr");
  });
});
