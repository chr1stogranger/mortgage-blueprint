import { describe, it, expect } from "vitest";
import { clampAdj, withAdj, fmtAdj, fmtRate, adjFromState } from "./rateAdj.js";

describe("rate adjustment", () => {
  it("snaps to 0.125 steps and caps at 1.50", () => {
    expect(clampAdj(0.5)).toBe(0.5);
    expect(clampAdj(0.13)).toBe(0.125);
    expect(clampAdj(2)).toBe(1.5);
    expect(clampAdj(-3)).toBe(-1.5);
    expect(clampAdj("x")).toBe(0);
    expect(clampAdj(undefined)).toBe(0);
  });
  it("adds to the market rate", () => {
    expect(withAdj(7.05, 0.5)).toBe(7.55);
    expect(withAdj(7.05, -0.25)).toBe(6.8);
    expect(withAdj(7.05, 0.125)).toBe(7.175);
    expect(withAdj(7.05, 0)).toBe(7.05);
  });
  it("formats with a real minus sign", () => {
    expect(fmtAdj(0.5)).toBe("+0.50%");
    expect(fmtAdj(-0.25)).toBe("−0.25%");
    expect(fmtAdj(0.125)).toBe("+0.125%");
    expect(fmtRate(7.5)).toBe("7.50%");
    expect(fmtRate(7.175)).toBe("7.175%");
  });
  it("reads a saved scenario", () => {
    expect(adjFromState({}).rateAdj).toBe(0);
    expect(adjFromState({ rateAdj: 0.5, rateAdjReason: "Investment property", rateAdjBy: "Chris" }))
      .toEqual({ rateAdj: 0.5, rateAdjReason: "Investment property", rateAdjSetAt: "", rateAdjBy: "Chris", rateAdjNmls: "" });
    expect(adjFromState({ rateAdj: 0, rateAdjReason: "x" }).rateAdjReason).toBe("");
  });
});
