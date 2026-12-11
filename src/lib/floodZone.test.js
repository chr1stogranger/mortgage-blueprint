import { describe, it, expect } from "vitest";
import { classifyFlood, floodSummary } from "./floodZone.js";

// Shapes as FEMA's layer answers them (read 2026-12-11).
const AE = { FLD_ZONE: "AE", ZONE_SUBTY: null, SFHA_TF: "T" };
const VE = { FLD_ZONE: "VE", ZONE_SUBTY: null, SFHA_TF: "T" };
const MIN = { FLD_ZONE: "X", ZONE_SUBTY: "AREA OF MINIMAL FLOOD HAZARD", SFHA_TF: "F" };
const MOD = { FLD_ZONE: "X", ZONE_SUBTY: "0.2 PCT ANNUAL CHANCE FLOOD HAZARD", SFHA_TF: "F" };
const LEVEE = { FLD_ZONE: "X", ZONE_SUBTY: "AREA WITH REDUCED FLOOD RISK DUE TO LEVEE", SFHA_TF: "F" };

describe("classifyFlood", () => {
  it("reads the zone at the address", () => {
    expect(classifyFlood([AE], [MIN, MOD, AE])).toEqual({ kind: "high", zone: "AE", near: null });
    expect(classifyFlood([VE], [VE])).toEqual({ kind: "coastal", zone: "VE", near: null });
    expect(classifyFlood([{ FLD_ZONE: "A99", ZONE_SUBTY: null, SFHA_TF: "T" }]).kind).toBe("high");
    expect(classifyFlood([MOD], [MOD]).kind).toBe("moderate");
    expect(classifyFlood([LEVEE], [MIN, LEVEE]).kind).toBe("levee");
    expect(classifyFlood([MIN], [MIN, MOD]).kind).toBe("minimal");
  });
  it("never calls a beach house minimal because its road is", () => {
    expect(classifyFlood([MIN], [MIN, VE, MOD])).toEqual({ kind: "near", zone: "X", near: "VE" });
    expect(classifyFlood([MOD], [AE, VE, MOD]).near).toBe("VE");
  });
  it("says so when FEMA has no answer for the spot", () => {
    expect(classifyFlood([], []).kind).toBe("unmapped");
    expect(classifyFlood([{ FLD_ZONE: "OPEN WATER", ZONE_SUBTY: null, SFHA_TF: "U" }], []).kind).toBe("unmapped");
    expect(classifyFlood([{ FLD_ZONE: "D", ZONE_SUBTY: null, SFHA_TF: "F" }], []).kind).toBe("unstudied");
  });
});

describe("floodSummary", () => {
  it("puts a chip on the closed row only where a lender may ask for a policy", () => {
    const chip = (kind) => floodSummary({ kind, zone: "AE", near: "AE" }).chip;
    expect(["coastal", "high", "near"].map(chip)).toEqual(["Flood zone", "Flood zone", "Check flood"]);
    expect(["levee", "moderate", "minimal", "unstudied", "unmapped"].map(chip).filter(Boolean)).toEqual([]);
  });
  it("is nothing for no answer", () => {
    expect(floodSummary(null)).toBeNull();
    expect(floodSummary({ error: "no_answer" })).toBeNull();
  });
});
