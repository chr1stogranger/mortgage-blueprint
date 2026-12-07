import { describe, it, expect } from "vitest";
import { firstHomeRule } from "./firstHome";

describe("firstHomeRule", () => {
  it("a first home answers No to owning, selling and Prop 19", () => {
    expect(firstHomeRule("firstTimeBuyer", true)).toEqual({ ownsProperties: false, hasSellProperty: false, showProp19: false });
  });
  it("owning, selling or Prop 19 answers No to a first home", () => {
    for (const f of ["ownsProperties", "hasSellProperty", "showProp19"]) {
      expect(firstHomeRule(f, true)).toEqual({ firstTimeBuyer: false });
    }
  });
  it("a No changes nothing else", () => {
    for (const f of ["firstTimeBuyer", "ownsProperties", "hasSellProperty", "showProp19"]) {
      expect(firstHomeRule(f, false)).toEqual({});
    }
    expect(firstHomeRule("showInvestor", true)).toEqual({});
  });
});
