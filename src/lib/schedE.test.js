import { describe, it, expect } from "vitest";
import { schedEOf, schedEYear, latestTaxYear } from "./schedE.js";
import { reoRow, reoDti, reoRentCounted } from "./reoDti.js";

// Chris's own sheet, 2024: line 20 is $38,883.
const Y24 = { rents: 2773, total: 38883, ins: 2186, interest: 2414, taxes: 0, dep: 20456, hoa: 0 };
const full = (adjusted) => ({ rents: adjusted + 1000, total: 1000 }); // a 12 month year netting `adjusted`
const row = (schedE, over = {}) => ({ id: 1, occupancy: "Invest.", propUse: "Investment", payment: 2962, includesTI: true, rentalIncome: 0, schedE, ...over });

describe("Schedule E", () => {
  it("matches Chris's sheet: -$11,054 for the year, -$921 a month", () => {
    const y = schedEYear(Y24);
    expect(y.total - y.addBacks).toBe(13827);
    expect(y.adjusted).toBe(-11054);
    expect(y.monthly).toBeCloseTo(-921.17, 2);
  });
  it("a blank second year is never averaged in as $0 (the sheet said -$461)", () => {
    const e = schedEOf(row({ method: "2yr", years: [Y24, {}] }));
    expect(e.twoYr).toBeNull();
    expect(e.method).toBe("1yr");
    expect(e.monthly).toBeCloseTo(-921.17, 2);
  });
  it("takes the full PITIA off after, in the row and the engine alike", () => {
    const r = row({ years: [Y24] });
    expect(reoRow(r, []).dti).toBeCloseTo(-3883.17, 2);
    expect(reoDti([r], []).reoInvestmentNet).toBeCloseTo(-3883.17, 2);
  });
  it("1-year unless the 2-year average is picked", () => {
    const years = [full(24000), full(12000)];
    expect(schedEOf(row({ years })).monthly).toBe(2000);
    expect(schedEOf(row({ years, method: "2yr" })).monthly).toBe(1500);
  });
  it("declining always goes off the most recent year", () => {
    const e = schedEOf(row({ years: [full(12000), full(24000)], method: "2yr" }));
    expect(e).toMatchObject({ declining: true, method: "1yr", monthly: 1000 });
  });
  it("12 months unless a short year is claimed, then days over 30", () => {
    const y = { ...full(6000), days: 180 };
    expect(schedEYear(y).monthly).toBe(500);
    expect(schedEYear({ ...y, short: true }).monthly).toBe(1000);
    expect(schedEYear({ ...full(6000), days: 365, short: true }).months).toBe(12);
    // dollars over months: (6000 + 6000) / (6 + 12)
    expect(schedEOf(row({ method: "2yr", years: [{ ...y, short: true }, full(6000)] })).twoYr).toBeCloseTo(666.67, 2);
  });
  it("does not count a year that cannot be right", () => {
    expect(schedEYear({ rents: 20000, dep: 5000 })).toMatchObject({ ready: false, problem: "total" });
    expect(schedEYear({ rents: 20000, total: 4000, dep: 5000 })).toMatchObject({ ready: false, problem: "over" });
    expect(reoRentCounted(row({ years: [{ rents: 20000 }] }, { rentalIncome: 2000 }))).toBe(1500);
  });
  it("75% of rent can be picked back, and a departing or second home never uses it", () => {
    expect(reoRentCounted(row({ use: "rent", years: [Y24] }, { rentalIncome: 2000 }))).toBe(1500);
    expect(schedEOf(row({ years: [Y24] }, { occupancy: "Departing", propUse: "Primary" })).on).toBe(false);
    expect(schedEOf(row({ years: [Y24] }, { occupancy: "Second", propUse: "Second Home" })).on).toBe(false);
  });
  it("the newest filed return rolls over on April 15", () => {
    expect(latestTaxYear(new Date(2026, 11, 15))).toBe(2025);
    expect(latestTaxYear(new Date(2027, 1, 1))).toBe(2025);
    expect(latestTaxYear(new Date(2027, 3, 15))).toBe(2026);
  });
});
