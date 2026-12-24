// A closed loan's prebuilt refinance through the app's own engine, with no
// statement. Every figure is made up.
import { describe, it, expect, beforeAll, vi, afterAll } from "vitest";
import { loadEngine } from "./engine.mjs";
import { sheetState } from "../../src/lib/feeDefaults.js";
import { calcPI } from "../../src/lib/finance.js";
import { prebuiltRefiState, prebuiltSummary, prebuiltWarnings } from "../../src/lib/prebuiltRefi.js";
import { closedFile as file } from "../../src/lib/prebuiltRefi.fixtures.js";

let createEngine;
beforeAll(async () => { ({ createEngine } = await loadEngine()); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 24, 10)); }, 240000);
afterAll(() => vi.useRealTimers());
const full = (e, p) => ({ ...e.save(), ...sheetState("refi", null, 1), ...prebuiltRefiState(p) });
// A blank page before each file, as the batch does.
const run = (p, e = createEngine()) => { e.load(createEngine().save()); e.load(full(createEngine(), p)); const { calc, state } = e.read(); return { calc, state, s: prebuiltSummary(state, calc), e }; };

describe("the prebuilt refinance in the engine", () => {
  it("knows the current payment with no statement, so savings, breakeven and the 3-point test compute", () => {
    const p = file(), { calc, s } = run(p);
    expect(calc.refiGap).toBe("");
    expect(s.currentPI).toBeCloseTo(calcPI(600000, 6.625, 30), 1);
    let bal = 600000; for (let i = 0; i < 7; i += 1) bal -= s.currentPI - bal * 0.06625 / 12;
    expect(s.estBalance).toBeCloseTo(bal, 0); // closed eight months ago, seven payments made
    expect(s.newLoan).toBeGreaterThan(s.estBalance - 2000); expect(s.newLoan).toBeLessThan(600000);
    expect(s.newPI).toBeCloseTo(calcPI(s.newLoan, 6.125, 30), 1);
    expect(s.monthlySavings).toBeCloseTo(s.currentPI - s.newPI, 1);
    expect(s.breakevenMonths).toBe(Math.ceil(s.closingCosts / s.monthlySavings));
    expect([calc.refiTest2Pass, calc.refiTest3Pass].every((x) => typeof x === "boolean")).toBe(true);
    expect(prebuiltWarnings(p, s)).toEqual([]);
  });
  it("the same tax and insurance on both sides: total savings are the P&I and MI savings", () => {
    for (const o of [{}, { includeEscrow: false }, { escrowInsWaived: true }, { loanType: "VA", includeEscrow: false }]) {
      const { calc } = run(file(o));
      expect(calc.refiMonthlyTotalSavings).toBeCloseTo(calc.refiPiMiSavings, 2);
    }
  });
  it.each([
    ["cash-out", file({ isRefi: true, refiPurpose: "Cash-Out", refiHomeValue: 900000, refiCurrentBalance: 540000, salesPrice: undefined }, { base_loan_amount: 540000, total_loan_amount: 540000 }), 540000],
    ["FHA", file({ loanType: "FHA", salesPrice: 500000, downPct: 3.5 }, { base_loan_amount: 482500, total_loan_amount: 490943.75 }), 490943.75],
    ["VA", file({ loanType: "VA", salesPrice: 760000, downPct: 0 }, { base_loan_amount: 700000, total_loan_amount: 715050 }), 715050],
    ["with MI", file({ salesPrice: 600000, downPct: 5 }, { base_loan_amount: 570000, total_loan_amount: 570000 }), 570000],
    ["jumbo", file({ loanType: "Jumbo", salesPrice: 2500000 }, { base_loan_amount: 1900000, total_loan_amount: 1900000 }), 1900000],
    ["15-year", file({ term: 15, rate: 5.99 }), 600000],
  ])("%s: a rate and term loan that saves money", (_, p, original) => {
    const { s, state } = run(p);
    expect(s).toMatchObject({ originalAmount: original, purpose: "Rate/Term", loanType: p.prefill.loanType, newRate: Number((p.prefill.rate - 0.5).toFixed(3)) });
    expect(state.refiCashOut).toBe(0);
    expect(s.monthlySavings).toBeGreaterThan(0); expect(s.breakevenMonths).toBeGreaterThan(0); expect(s.ltv).toBeLessThanOrEqual(100);
    expect(s.newLoan).toBeLessThan(original * 1.005);
  });
  it("nothing of the last file is left in the next one", () => {
    const a = file({ city: "San Francisco", salesPrice: 1900000, loanType: "FHA", includeEscrow: true }, { base_loan_amount: 900000, total_loan_amount: 915750, funded_date: "2026-01-10" });
    const { e } = run(a);
    const p = file({ includeEscrow: false }, { funded_date: null });
    expect(run(p, e).e.save()).toEqual(run(p).e.save());
    expect(run(p, e).state.refiClosedDate).toBe("");
    expect(run(file(), e).e.save()).toEqual(run(file()).e.save());
  });
});

describe("opening a file is not answering its escrow questions", () => {
  const saved = { refiCurEscrowTax: false, refiCurEscrowIns: false, refiNewEscrowTax: true, refiNewEscrowIns: true };
  const pair = (e) => { const { state } = e.read(); return [state.refiNewEscrowTax, state.refiNewEscrowIns]; };
  it("a new loan with escrow over a current one without keeps it, open after open", () => {
    const e = createEngine(); e.load({ ...e.save(), isRefi: true, ...saved });
    expect(pair(e)).toEqual([true, true]);
    e.reopen(); expect(pair(e)).toEqual([true, true]);
    const on = createEngine(); on.load({ ...on.save(), isRefi: true, ...saved, refiCurEscrowTax: true, refiCurEscrowIns: true, refiNewEscrowTax: false, refiNewEscrowIns: false }); on.reopen();
    expect(pair(on)).toEqual([false, false]);
  });
  it("the new loan still follows an answer given on the current one, until it has its own", () => {
    const e = createEngine(); e.load({ ...e.save(), isRefi: true });
    e.set("refiCurEscrowTax", false); expect(pair(e)).toEqual([false, true]);
    e.load({ ...e.save(), ...saved }); e.set("refiCurEscrowIns", true); e.set("refiCurEscrowIns", false);
    expect(pair(e)).toEqual([true, true]);
  });
});
