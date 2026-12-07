import { describe, it, expect } from "vitest";
import { normalizeReserveReq, otherFinancedHomes, reservesRequired, reservesLabel } from "./reserves.js";

describe("normalizeReserveReq", () => {
  it("defaults to the program", () => {
    expect(normalizeReserveReq(null)).toEqual({ mode: "default", months: null, perHome: null, amount: null, source: "" });
  });
  it("keeps blanks blank and drops junk", () => {
    const r = normalizeReserveReq({ mode: "aus", amount: "", source: "XYZ", months: -2 });
    expect(r).toMatchObject({ mode: "aus", amount: null, source: "", months: null });
  });
});

describe("otherFinancedHomes", () => {
  const reos = [
    { id: 1, address: "1 A St", payment: 2000, includesTI: false, reoTax: 300, reoIns: 100, reoHoa: 0 },
    { id: 2, address: "2 B St", payment: 0, mortgageBalance: 0 },       // free and clear
    { id: 3, address: "3 C St", payment: 1500, includesTI: true },      // its lien is paid at escrow
    { id: 4, address: "4 D St", payment: 900, includesTI: true },       // sold before closing
  ];
  const debts = [{ id: "d3", type: "Mortgage", monthly: 1500, linkedReoId: "3", payoff: "Yes - at Escrow" }];
  it("counts only homes still carrying a loan, with their own payment", () => {
    const homes = otherFinancedHomes(reos, debts, 4);
    expect(homes.map((h) => h.id)).toEqual([1]);
    expect(homes[0].payment).toBe(2400);
  });
});

describe("reservesRequired", () => {
  const homes = [{ id: 1, payment: 2400 }, { id: 2, payment: 1600 }];
  it("program default", () => {
    const r = reservesRequired({ setting: null, defaultMonths: 12, payment: 5000, homes });
    expect(r).toMatchObject({ mode: "default", req: 60000, months: 12 });
  });
  it("months of this payment plus months per other financed home", () => {
    const r = reservesRequired({ setting: { mode: "months", months: 6, perHome: 6 }, defaultMonths: 12, payment: 5000, homes });
    expect(r.req).toBe(6 * 5000 + 6 * 4000);
    expect(reservesLabel(r)).toBe("Reserves Required (6 mo + 6 per home)");
  });
  it("the AUS figure wins as typed", () => {
    const r = reservesRequired({ setting: { mode: "aus", amount: 18250, source: "DU" }, defaultMonths: 3, payment: 5000, homes });
    expect(r).toMatchObject({ mode: "aus", req: 18250, months: 3.7 });
    expect(reservesLabel(r)).toBe("Reserves Required (DU)");
  });
  it("an AUS pick with no figure yet falls back to the default", () => {
    const r = reservesRequired({ setting: { mode: "aus" }, defaultMonths: 3, payment: 5000, homes });
    expect(r).toMatchObject({ mode: "default", req: 15000 });
  });
});
