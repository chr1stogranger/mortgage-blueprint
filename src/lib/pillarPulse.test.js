import { describe, it, expect } from "vitest";
import { newlyCleared, visibleShare, pulseLabel, HOUSE_SEEN } from "./pillarPulse.js";

describe("newlyCleared", () => {
  it("finds the pillars that just cleared", () => {
    expect(newlyCleared([true, true, false, false, false], [true, true, true, false, false])).toEqual([2]);
    expect(newlyCleared([false, false, false, false, false], [true, false, false, true, true])).toEqual([0, 3, 4]);
  });
  it("ignores a pillar that was lost, or nothing changing", () => {
    expect(newlyCleared([true, true, true], [true, false, true])).toEqual([]);
    expect(newlyCleared([true, false], [true, false])).toEqual([]);
  });
  it("treats a different number of pillars as a different file", () => {
    expect(newlyCleared([false, false, false], [true, true, true, true, true])).toEqual([]);
    expect(newlyCleared(null, [true])).toEqual([]);
  });
});

describe("visibleShare", () => {
  const vh = 800;
  it("is 1 when the whole box is on screen and 0 when none of it is", () => {
    expect(visibleShare({ top: 100, bottom: 400, height: 300 }, vh)).toBe(1);
    expect(visibleShare({ top: 900, bottom: 1200, height: 300 }, vh)).toBe(0);
    expect(visibleShare({ top: -500, bottom: -200, height: 300 }, vh)).toBe(0);
  });
  it("counts the part inside the viewport", () => {
    expect(visibleShare({ top: 650, bottom: 950, height: 300 }, vh)).toBeCloseTo(0.5);
    expect(visibleShare({ top: 740, bottom: 1040, height: 300 }, vh)).toBeLessThan(HOUSE_SEEN);
  });
  it("is 0 for a box with no height (a folded section)", () => {
    expect(visibleShare({ top: 100, bottom: 100, height: 0 }, vh)).toBe(0);
    expect(visibleShare(null, vh)).toBe(0);
  });
});

describe("pulseLabel", () => {
  it("says where the tap goes", () => {
    expect(pulseLabel(false)).toBe("See the house");
    expect(pulseLabel(true)).toBe("See your home");
  });
});
