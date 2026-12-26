import { describe, it, expect } from "vitest";
import { refiBillRows, refiMonthly, refiMonthlyLines, refiPayTotals, refiTotalLabel, refiTotalNote } from "./refiPayTable.js";
import { refiEscrowShift } from "./refiEscrow.js";

// Made-up loan: P&I 3,000 -> 2,700, tax 700, insurance 130, HOA 400.
const calcFor = (cur, nw, over = {}) => ({
  refiEffPI: 3000, refiNewPi: 2700, refiNewMI: 0, refiLienPmtCur: 0, refiLienPmtNew: 0, refiDebtPmtSaved: 0,
  refiCurMonthlyTax: 700, refiCurMonthlyIns: 130, refiNewMonthlyTax: 700, refiNewMonthlyIns: 130,
  refiCurHasTax: cur.tax, refiCurHasIns: cur.ins, refiNewEscrowTax: nw.tax, refiNewEscrowIns: nw.ins, ...over,
});
// The engine's own savings (MortgageBlueprint.jsx, refiMonthlyTotalSavings).
const engineSavings = (c, mi = 0) => {
  const held = (tax, ins, t, i) => (t ? tax : 0) + (i ? ins : 0);
  const moved = refiEscrowShift({ cur: { tax: c.refiCurMonthlyTax, ins: c.refiCurMonthlyIns }, nw: { tax: c.refiNewMonthlyTax, ins: c.refiNewMonthlyIns },
    curIn: { tax: c.refiCurHasTax, ins: c.refiCurHasIns }, newIn: { tax: c.refiNewEscrowTax, ins: c.refiNewEscrowIns } });
  return (c.refiEffPI + held(c.refiCurMonthlyTax, c.refiCurMonthlyIns, c.refiCurHasTax, c.refiCurHasIns) + mi + (c.refiLienPmtCur - c.refiLienPmtNew) + c.refiDebtPmtSaved)
    - (c.refiNewPi + c.refiNewMI + held(c.refiNewMonthlyTax, c.refiNewMonthlyIns, c.refiNewEscrowTax, c.refiNewEscrowIns)) - moved;
};
const table = (calc, hoa = 400, currentMI = 0) => { const bills = refiBillRows({ calc, hoa }); return { bills, ...refiPayTotals({ calc, currentMI, bills }) }; };
const yes = { tax: true, ins: true }, no = { tax: false, ins: false };

describe("the Refi Summary's monthly total", () => {
  it("counts tax, insurance and HOA on both loans, whoever pays them, and leaves the savings alone", () => {
    for (const cur of [yes, no, { tax: true, ins: false }]) for (const nw of [yes, no, { tax: false, ins: true }]) {
      const c = calcFor(cur, nw), t = table(c);
      expect([t.cur, t.nw]).toEqual([4230, 3930]);
      expect(t.cur - t.nw).toBeCloseTo(engineSavings(c), 6);
    }
  });
  it("lists HOA only when there are dues, the same on both sides", () => {
    expect(table(calcFor(yes, yes)).bills.find((r) => r.label === "HOA")).toEqual({ label: "HOA", cur: 400, nw: 400 });
    expect(table(calcFor(yes, yes), 0).bills.map((r) => r.label)).toEqual(["Taxes", "Insurance"]);
  });
  it("counts MI, liens that stay or go and debts paid off", () => {
    const c = calcFor(no, no, { refiNewMI: 50, refiLienPmtCur: 500, refiLienPmtNew: 200, refiDebtPmtSaved: 90 });
    const t = table(c, 400, 80);
    expect([t.cur, t.nw]).toEqual([4900, 4180]);
    expect(t.cur - t.nw).toBeCloseTo(engineSavings(c, 80), 6);
  });
  it("never makes up a current bill: an estimate shows on the new loan and stays out of both totals", () => {
    const c = calcFor(no, { tax: true, ins: true }, { refiCurMonthlyIns: 0, refiNewMonthlyIns: 233 });
    const t = table(c, 0);
    expect(t.bills[1]).toMatchObject({ label: "Insurance", cur: null, nw: 233 });
    expect([t.cur, t.nw]).toEqual([3700, 3400]);
    expect(t.cur - t.nw).toBeCloseTo(engineSavings(c), 6);
  });
  it("the lines under a total add up to it, for both loans and every escrow choice", () => {
    for (const cur of [yes, no, { tax: true, ins: false }]) for (const nw of [yes, no, { tax: false, ins: true }]) {
      const calc = calcFor(cur, nw, { refiCurrentMI: 80, refiNewMI: 50, refiLienPmtCur: 500, refiLienPmtNew: 200, refiDebtPmtSaved: 90 });
      const mo = refiMonthly({ calc, hoa: 400 });
      expect([mo.cur, mo.nw]).toEqual([4900, 4180]);
      for (const side of ["cur", "nw"]) expect(refiMonthlyLines({ calc, hoa: 400, side }).reduce((s, [, v]) => s + v, 0)).toBe(mo[side]);
    }
  });
  it("a line says where its bill is paid on that loan", () => {
    const labels = (cur, nw, side) => refiMonthlyLines({ calc: calcFor(cur, nw), hoa: 0, side }).map(([l]) => l)[1];
    expect([labels(yes, no, "cur"), labels(yes, no, "nw")]).toEqual(["Taxes (in the payment today)", "Taxes (now paid directly)"]);
    expect([labels(no, yes, "cur"), labels(no, yes, "nw")]).toEqual(["Taxes (paid directly today)", "Taxes (newly escrowed)"]);
    expect([labels(yes, yes, "cur"), labels(no, no, "nw")]).toEqual(["Taxes", "Taxes (paid directly)"]);
  });
  it("says in words what the total holds and what it leaves out", () => {
    expect(refiTotalNote({ calc: calcFor(no, no), hoa: 400 })).toBe("includes taxes, insurance and HOA");
    const c = calcFor(no, yes, { refiCurMonthlyIns: 0 });
    expect(refiTotalNote({ calc: c })).toBe("includes taxes; insurance not included, no bill entered yet");
    expect(refiMonthlyLines({ calc: c }).at(-1)).toEqual(["Insurance (estimate, not in total)", 130]);
    expect(refiMonthlyLines({ calc: c, side: "cur" }).map(([l]) => l)).toEqual(["Principal & Interest", "Taxes (paid directly today)"]);
  });
  it("with the bills hidden the total says what it is", () => {
    expect(refiPayTotals({ calc: calcFor(yes, yes), bills: [] })).toEqual({ cur: 3000, nw: 2700 });
    expect([refiTotalLabel(true), refiTotalLabel(false)]).toEqual(["Total Monthly Payment", "Total P&I + MI"]);
  });
});
