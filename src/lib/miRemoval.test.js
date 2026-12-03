import { describe, it, expect } from "vitest";
import { miRemoval, miKindOf } from "./miRemoval.js";

describe("miRemoval", () => {
  it("leads conventional with the refinance, marked most common", () => {
    const r = miRemoval({ kind: "pmi", ltv: 0.95, termYears: 30 });
    expect(r.rules[0]).toMatchObject({ head: "Refinance at 20% equity", common: true });
    expect(r.rules.filter((x) => x.common)).toHaveLength(1);
    expect(r.rules.find((x) => x.head === "Halfway point").body).toMatch(/year 15 on a 30-year/);
  });
  it("FHA life of loan under 10% down; refinance is the common way out", () => {
    expect(miRemoval({ kind: "mip", ltv: 0.965 }).summary).toMatch(/life of the loan/);
    expect(miRemoval({ kind: "mip", ltv: 0.9 }).summary).toMatch(/11 years/);
    expect(miRemoval({ kind: "mip", ltv: 0.965 }).rules.some((x) => x.common)).toBe(true);
  });
  it("kinds", () => {
    expect(miKindOf("Conventional")).toBe("pmi");
    expect(miKindOf("VA")).toBe("none");
    expect(miRemoval({ kind: "none" })).toBeNull();
  });
});
