import { describe, it, expect } from "vitest";
import { guestFlags, normLevel, GUEST_LEVELS, LEVEL_LABEL, LEVEL_SAYS, realtorHidesSection, realtorHidesTab } from "./guestLevels.js";

describe("guest levels", () => {
  it("reads anything unknown as full, the level every guest had before levels", () => {
    expect(normLevel(undefined)).toBe("full");
    expect(normLevel("Realtor")).toBe("realtor");
    expect(normLevel("agent")).toBe("full");
  });

  it("makes view-only and realtor read-only, and only a realtor loses the qualifying side", () => {
    expect(guestFlags("full")).toEqual({ level: "full", restricted: false, realtor: false });
    expect(guestFlags("view")).toEqual({ level: "view", restricted: true, realtor: false });
    expect(guestFlags("realtor")).toEqual({ level: "realtor", restricted: true, realtor: true });
    expect(guestFlags(undefined).restricted).toBe(false);
  });

  it("has a name and a plain line for every level", () => {
    for (const l of GUEST_LEVELS) {
      expect(LEVEL_LABEL[l]).toBeTruthy();
      expect(LEVEL_SAYS[l].length).toBeGreaterThan(20);
    }
    expect(LEVEL_SAYS.realtor).toMatch(/Never income, assets, debts or credit/);
  });

  it("leaves the qualifying sections and tabs off a realtor's page, and keeps the home and the loan", () => {
    for (const id of ["overview-assets", "overview-credit", "overview-debts", "overview-reo", "overview-income", "overview-dti", "overview-afford", "overview-tax", "overview-qualification", "overview-setup", "overview-seller", "overview-prop19"]) {
      expect(realtorHidesSection(id)).toBe(true);
    }
    for (const id of ["overview-payment", "overview-costs", "overview-equity", "overview-rentvbuy", "overview-investor"]) {
      expect(realtorHidesSection(id)).toBe(false);
    }
    for (const k of ["income", "debts", "assets", "qualify", "tax", "reo", "notes", "changes", "pipeline", "sell", "prop19"]) expect(realtorHidesTab(k)).toBe(true);
    for (const k of ["overview", "compare", "team", "summary", "settings", "learn"]) expect(realtorHidesTab(k)).toBe(false);
  });
});
