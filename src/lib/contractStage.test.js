import { describe, it, expect } from "vitest";
import { inContract, costsStrip } from "./contractStage.js";

describe("inContract", () => {
  it("shopping or pre-approved is not", () => {
    expect(inContract()).toBe(false);
    expect(inContract({ live: null, ratified: "" })).toBe(false);
  });
  it("a loan in process is, for its own kind of loan", () => {
    const live = { stage: "LOAN_SETUP", purpose: "purchase" };
    expect(inContract({ live, isRefi: false })).toBe(true);
    expect(inContract({ live, isRefi: null })).toBe(true);
    expect(inContract({ live, isRefi: true })).toBe(false);
    expect(inContract({ live: { stage: "DOCS_OUT", purpose: "refinance" }, isRefi: true })).toBe(true);
    expect(inContract({ live: { stage: "DOCS_OUT" }, isRefi: true })).toBe(true);
  });
  it("a funded loan is over", () => {
    expect(inContract({ live: { stage: "LOAN_FUNDED", purpose: "purchase" } })).toBe(false);
  });
  it("a typed contract date is enough", () => {
    expect(inContract({ ratified: "2026-12-20" })).toBe(true);
  });
});

describe("costsStrip", () => {
  it("is off while shopping, and only the switch when sharing is on", () => {
    expect(costsStrip()).toBe("");
    expect(costsStrip({ shared: true })).toBe("shared");
  });
  it("is whole in contract, with a statement's fees, or mid-read", () => {
    for (const k of ["contract", "fromStatement", "busy"]) expect(costsStrip({ [k]: true, shared: true })).toBe("full");
  });
});
