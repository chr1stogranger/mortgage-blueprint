// The whole ?prebuild= batch over nineteen made-up closed loans, through the
// app's own engine, on six different days. The arithmetic is done again here on
// its own (nothing below imports the app's math). PRINT=1 prints the table.
import { describe, it, expect, beforeAll, vi, afterAll } from "vitest";
import { loadEngine } from "./engine.mjs";
import { sheetState } from "../../src/lib/feeDefaults.js";
import { normalizeArivePrefill, withAriveLoan, withCurrentMortgage } from "../../src/lib/arivePrefill.js";
import { homeState, prebuiltRefiState, editSignature, loanFacts, refiIsOf, closedIsOf, prebuiltVerdict, armLabel, REFI_NAME, closedEdits } from "../../src/lib/prebuiltRefi.js";
import { runPrebuild } from "../../src/lib/prebuildRunner.js";
import { closedFile } from "../../src/lib/prebuiltRefi.fixtures.js";
import { stampSettled, normalizeSettled, settledTerms, statementFromReading, buildPlan, planPatch, CURRENT_KEYS } from "../../src/lib/settlement.js";
import { refiCashTable, eligibleLine } from "../../src/lib/refiUpfront.js";
import { changedKeys } from "../../src/hooks/useBlueprintSync.js";

const DAYS = ["2026-12-24", "2027-01-31", "2027-02-28", "2028-02-29", "2027-03-15", "2027-03-05"];
const pad = (v) => String(v).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
/** The 10th, `months` before today. */
const ago = (today, months) => iso(new Date(today.getFullYear(), today.getMonth() - months, 10));

const files = (t) => {
  const f = (months, pf, loan) => closedFile(pf, { funded_date: ago(t, months), ...loan });
  const amt = (base, total = base, rest = {}) => ({ base_loan_amount: base, total_loan_amount: total, ...rest });
  return {
    "conv 80%": f(5, { salesPrice: 1000000, downPct: 20 }, amt(800000)),
    // One payment made: a month of interest and the fee are more than has been paid down.
    "conv 85% edge": f(2, { salesPrice: 700000, downPct: 15, creditScore: 720 }, amt(595000)),
    "conv 90% edge": f(2, { salesPrice: 700000, downPct: 10, creditScore: 720 }, amt(630000)),
    "conv 95% edge": f(2, { salesPrice: 700000, downPct: 5, creditScore: 720 }, amt(665000)),
    "USDA 30 mo": f(30, { loanType: "USDA", salesPrice: 400000, downPct: 0, creditScore: 700 }, amt(400000, 404000, { mortgage_type: "USDA" })),
    "conv 90% MI": f(6, { salesPrice: 700000, downPct: 10, creditScore: 720 }, amt(630000)),
    "cash-out file": f(7, { isRefi: true, refiPurpose: "Cash-Out", refiHomeValue: 900000, salesPrice: undefined, refiCurrentBalance: 540000 }, amt(540000, 540000, { purpose: "Refinance", property_value: 900000 })),
    "FHA 4 mo": f(4, { loanType: "FHA", salesPrice: 500000, downPct: 3.5, creditScore: 680 }, amt(482500, 490943.75, { mortgage_type: "FHA" })),
    "FHA 30 mo": f(30, { loanType: "FHA", salesPrice: 500000, downPct: 3.5, creditScore: 680 }, amt(482500, 490943.75, { mortgage_type: "FHA" })),
    "VA 2 mo": f(2, { loanType: "VA", salesPrice: 700000, downPct: 0 }, amt(700000, 715050, { mortgage_type: "VA" })),
    "VA exempt": f(2, { loanType: "VA", salesPrice: 700000, downPct: 0 }, amt(700000, 700000, { mortgage_type: "VA" })),
    "15-year": f(5, { term: 15, rate: 5.99, salesPrice: 800000, downPct: 25 }, amt(600000)),
    "20-year": f(5, { term: 20, rate: 6.25, salesPrice: 800000, downPct: 25 }, amt(600000)),
    "7/6 ARM jumbo": f(5, { loanType: "Jumbo", rate: 6.125, salesPrice: 2500000, downPct: 24 }, amt(1900000, 1900000, { product: "Jumbo 7/6 SOFR ARM" })),
    "Non-QM": f(5, { loanType: "Conventional", rate: 7.375, salesPrice: 1200000, downPct: 25 }, amt(900000, 900000, { mortgage_type: "NonQM" })),
    "over the limit": f(5, { salesPrice: 2500000, downPct: 24 }, amt(1900000)), // the file says Conventional
    Texas: f(5, { city: "Austin", propertyState: "Texas", salesPrice: 600000, downPct: 25 }, amt(450000)),
    "no value": f(5, { salesPrice: undefined, downPct: undefined }, amt(500000, 500000, { property_value: null })),
    HELOC: f(5, {}, { mortgage_type: "HELOC" }),
  };
};

const pi = (loan, rate, years) => { const r = rate / 1200, k = years * 12; return loan * r * (1 + r) ** k / ((1 + r) ** k - 1); };
const cents = (v) => Math.round(v * 100) / 100;

/** The loan worked out by hand: one payment a month from the 2nd month after funding. */
function byHand(state, s, today, early = 0) {
  const { originalAmount: orig, currentRate: rate } = s, years = state.refiOriginalTerm, pay = pi(orig, rate, years);
  const [fy, fm] = s.closedDate.split("-").map(Number), close = day(s.newClosing);
  const step = (b) => b - (pay - b * rate / 1200);
  let bal = orig, due = new Date(fy, fm + 1 - early, 1), thru = new Date(fy, fm - early, 1); // interest is prepaid to the 1st after funding
  while (due <= today) { bal = step(bal); thru = due; due = new Date(due.getFullYear(), due.getMonth() + 1, 1); }
  const now = bal;
  const dow = new Date(close.getFullYear(), close.getMonth(), 15).getDay(), grace = dow === 6 ? 17 : dow === 0 ? 16 : 15;
  const last = close.getDate() > grace ? new Date(close.getFullYear(), close.getMonth(), 1) : new Date(close.getFullYear(), close.getMonth() - 1, 1);
  while (due <= last) { bal = step(bal); thru = due; due = new Date(due.getFullYear(), due.getMonth() + 1, 1); }
  const days = Math.max(0, Math.round((close - thru) / 86400000));
  return { pay, now, principal: bal, payoff: bal + bal * rate / 100 / 365 * days + 300 };
}

let createEngine;
beforeAll(async () => { ({ createEngine } = await loadEngine()); vi.useFakeTimers({ toFake: ["Date"] }); }, 240000);
afterAll(() => vi.useRealTimers());

async function batch(on, { asClosed = {}, make = files } = {}) {
  const today = new Date(`${on}T10:00:00`); vi.setSystemTime(today);
  const all = make(today), names = Object.keys(all), saved = [];
  const blank = createEngine().save(), e = createEngine();
  const compute = async (state) => { e.load(blank); e.load(state); const { calc } = e.read(); return { calc, state: e.save(), calcSummary: {} }; };
  const results = await runPrebuild(names.map((_, i) => ({ guid: `file-${i}`, client: "new" })), {
    sleep: async () => {}, now: () => today.getTime(),
    fetchImport: async (g) => all[names[Number(g.slice(5))]], fetchBookClients: async () => [], createBorrower: async (b) => ({ id: `c${saved.length}`, ...b }),
    fetchScenarios: async () => [], createScenario: async (s) => { saved.push(s); return { id: `s${saved.length}` }; },
    closedState: (p) => { const pf = normalizeArivePrefill(p.prefill); return withCurrentMortgage({ ...blank, ...sheetState(pf.isRefi ? "refi" : "purchase", null, 1), ...withAriveLoan(pf, p.loan), ...homeState(pf, null), ...(typeof asClosed === "function" ? asClosed(p) : asClosed) }); },
    refiState: (p, closed) => ({ ...blank, ...sheetState("refi", null, 1), ...prebuiltRefiState(p, { today, closed, illustration: true }) }),
    compute,
  });
  const out = {};
  for (let i = 0, k = 0; i < names.length; i += 1) {
    const r = results[i]; if (r.refi !== "created") { out[names[i]] = { r }; continue; }
    const closed = saved[k++], refi = saved[k++]; expect(refi.name).toBe(REFI_NAME);
    out[names[i]] = { r, payload: all[names[i]], s: r.summary, closed: closed.state_data, state: refi.state_data, ...(await compute(refi.state_data)) };
  }
  return { out, today };
}

const line = (n, { r, s }) => (s ? [n, s.originalAmount, s.estBalance, s.newRate, s.newLoan, s.newPI, `${s.currentMI}/${s.newMI}`, `${s.upfrontFee}-${s.upfrontRefund}`, s.monthlySavings, s.closingCosts, s.cashToClose, s.breakevenMonths, s.ltv, s.newClosing, s.eligibleFrom || "-", r.warnings.join("; ") || "-"] : [n, r.refi, r.reason || r.error]).join(" | ");

describe.each(DAYS)("nineteen closed loans on %s", (on) => {
  let out, today;
  beforeAll(async () => { ({ out, today } = await batch(on)); if (process.env.PRINT) console.log([on, ...Object.entries(out).map(([n, x]) => line(n, x))].join("\n")); });

  it("P&I, balance, payoff, new loan, savings, cash and breakeven agree with the sums done by hand", () => {
    for (const [name, { s, state, calc, r }] of Object.entries(out)) {
      if (!s) { expect(name).toBe("HELOC"); expect(r.refi).toBe("skipped"); continue; }
      const h = byHand(state, s, today), at = (a, b, digits = 1) => expect(a, name).toBeCloseTo(b, digits);
      at(s.currentPI, h.pay); at(s.estBalance, h.now); at(calc.refiPayoffBalance, h.principal); at(calc.refiPayoffAmount, h.payoff);
      const base = h.payoff - s.upfrontRefund - (s.cappedAtLtv?.cash || 0);
      const feeRate = { irrrl: name === "VA exempt" ? 0 : 0.005, streamline: 0.0175 }[s.program] || (name === "USDA 30 mo" ? 0.01 : 0);
      at(s.upfrontFee, base * feeRate); at(s.newLoan, base * (1 + feeRate)); at(s.newPI, pi(base * (1 + feeRate), s.newRate, s.term));
      at(s.monthlySavings, h.pay + s.currentMI - s.newPI - s.newMI);
      at(s.cashToClose, s.closingCosts + calc.totalPrepaidExp - calc.refiNetCredits + (s.cappedAtLtv?.cash || 0));
      expect(s.breakevenMonths, name).toBe(s.monthlySavings > 0 ? Math.ceil(s.closingCosts / calc.refiPiMiSavings) : null);
      if (s.homeValue > 0) at(s.ltv, base / s.homeValue * 100);
      expect(s.newRate, name).toBe(cents((s.currentRate - 0.5) * 1000) / 1000);
      expect(r.error, name).toBeNull();
    }
  });

  it("80% stays at 80%: no insurance added, the difference in the cash to close", () => {
    const { s, r } = out["conv 80%"];
    expect(s.newLoan).toBeLessThanOrEqual(800000); expect(s.newMI).toBe(0);
    if (s.cappedAt80) { expect(s.newLoan).toBe(800000); expect(r.warnings.join()).toMatch(/held at 80%/); }
    for (const [name, x] of Object.entries(out)) if (x.s && !(x.s.currentMI > 0)) { expect(x.s.newMI, name).toBe(0); expect(x.r.warnings.join(), name).not.toMatch(/adds mortgage insurance/); }
    expect(out["conv 90% MI"].s.newMI).toBeGreaterThan(0); expect(out["conv 90% MI"].s.cappedAt80).toBe(0);
  });

  it("mortgage insurance never moves up a step over the payoff's interest and fee, and is priced at the new loan's own step", () => {
    for (const [name, top] of [["conv 85% edge", 85], ["conv 90% edge", 90], ["conv 95% edge", 95]]) {
      const { s, r, calc } = out[name];
      expect(calc.refiPayoffAmount, name).toBeGreaterThan(700000 * top / 100); // it would have gone over
      expect(s.cappedAtLtv.ltv, name).toBe(top); expect(s.newLoan, name).toBe(700000 * top / 100); expect(s.cappedAt80, name).toBe(0);
      expect(s.cappedAtLtv.cash, name).toBeCloseTo(calc.refiPayoffAmount - s.newLoan, 1); expect(s.cappedAtLtv.cash, name).toBeLessThanOrEqual(calc.refiPayoffBalance * 0.015);
      expect(Math.abs(s.newMI - s.currentMI), name).toBeLessThan(1); expect(r.warnings.join(), name).toMatch(new RegExp(`held at ${top}%`));
    }
  });

  it("the cash to close card, the header and the Refi Summary are one figure, and the card's rows add up to it", () => {
    for (const [name, x] of Object.entries(out)) {
      if (!x.s) continue;
      const t = refiCashTable(x.calc), sum = t.rows.reduce((a, [, v]) => a + v, 0);
      expect(t.held?.amount || 0, name).toBeCloseTo(x.s.cappedAtLtv?.cash || 0, 1); // the note is beside the rows, not in the sum
      expect(sum, name).toBeCloseTo(t.total, 4); expect(t.total, name).toBeCloseTo(x.calc.refiEstCashOut, 4); expect(-t.total, name).toBeCloseTo(x.s.cashToClose, 1);
      const fee = t.rows.find(([l]) => /financed/.test(l)); expect(!!fee, name).toBe(x.s.upfrontFee > 0);
      if (fee) expect(-fee[1], name).toBeCloseTo(x.s.upfrontFee, 1);
    }
    for (const n of ["FHA 4 mo", "FHA 30 mo", "VA 2 mo", "USDA 30 mo"]) expect(out[n].s.upfrontFee, n).toBeGreaterThan(0);
  });

  it("one savings figure in the 3-Point Test, no Cost of Waiting, and a verdict that says would", () => {
    for (const [name, { s, calc, state }] of Object.entries(out)) {
      if (!s) continue;
      expect(calc.refiCostOfWaiting, name).toEqual([]);
      const v = prebuiltVerdict(state.refiPrebuilt, calc); expect(v.head, name).toBe(`At ${s.newRate.toFixed(3)}% this refinance would pass ${calc.refiTestScore} of 3`);
      if (s.monthlySavings > 0) {
        expect(v.line, name).toContain(`$${Math.round(calc.refiPiMiSavings).toLocaleString("en-US")} a month`);
        let bal = calc.refiNewLoanAmt, k = 0; while (bal > 0.01 && k < 600) { bal -= calc.refiNewPi + calc.refiPiMiSavings - bal * s.newRate / 1200; k += 1; }
        expect(calc.refiAccelPayoff.newPayoffMos, name).toBe(k);
      }
      expect(eligibleLine(calc, today) !== "", name).toBe(s.eligibleFrom > iso(today));
    }
  });

  it("a scenario opens as it was saved: no notice, no other home's transfer tax, nothing to save again", () => {
    for (const [name, x] of Object.entries(out)) {
      if (!x.s) continue;
      for (const row of [x.closed, x.state]) {
        expect([row.autoJumboSwitch, row.prebuiltFrom, row.borrowerName], name).toEqual([false, x.r.guid, "Sample Person"]);
        const e = createEngine(); e.load(out.Texas.closed); e.load(row); // some other scenario was on screen
        expect(changedKeys(row, e.save()), name).toEqual([]);
      }
      expect(editSignature(x.state), name).toBe(x.state.refiPrebuilt.sig);
      // Before this, an open changed these two and saved: neither is part of the mark.
      expect(editSignature({ ...x.state, borrowerName: "Anyone", transferTaxCity: "Not listed" }), name).toBe(x.state.refiPrebuilt.sig);
      const facts = loanFacts(x.payload, today); expect([closedIsOf(x.closed, facts), refiIsOf(x.state, facts)], name).toEqual([true, true]);
    }
    expect([out["7/6 ARM jumbo"].closed.loanType, out["7/6 ARM jumbo"].state.loanType, out["7/6 ARM jumbo"].state.refiCurrentLoanType]).toEqual(["Jumbo", "Jumbo", "Jumbo"]);
    expect(out["over the limit"].state.loanType).toBe("Jumbo"); expect(out["over the limit"].state.refiCurrentLoanType).toBe(out["over the limit"].closed.loanType);
  });

  it("VA to VA is an IRRRL and FHA to FHA a streamline, closing no earlier than either allows", () => {
    for (const name of ["FHA 4 mo", "FHA 30 mo", "VA 2 mo", "VA exempt"]) {
      const { s, r, calc } = out[name], [y, m] = s.closedDate.split("-").map(Number);
      const sevenMonthsOn = new Date(y, m + 1, 1 + 210); // the longer of 210 days and the sixth payment
      expect(s.eligibleFrom, name).toBe(iso(sevenMonthsOn)); expect(s.newClosing >= s.eligibleFrom, name).toBe(true);
      expect(calc.refiMaxLtv, name).toBeNull(); expect(calc.refiLtvOk ?? true, name).toBe(true);
      expect(/cannot close before/.test(r.warnings.join()), name).toBe(s.eligibleFrom > iso(today));
      expect(calc.refiNewLoanAmt - calc.refiNewBaseLoan, name).toBeCloseTo(calc.vaFundingFee + calc.fhaUp, 2);
    }
    expect(out["VA exempt"].s.upfrontFee).toBe(0); expect(out["VA exempt"].r.warnings.join()).toMatch(/read as exempt/);
    // FHA's refund: 82% less 2 for each month since closing, of the 1.75% paid.
    const f = out["FHA 30 mo"].s, a = day(f.closedDate), b = day(f.newClosing);
    const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + (b.getDate() > a.getDate() ? 1 : 0);
    expect(f.upfrontRefund).toBeCloseTo((490943.75 - 482500) * (82 - 2 * months) / 100, 1);
    for (const n of ["conv 80%", "Non-QM", "7/6 ARM jumbo"]) { expect(out[n].s.eligibleFrom).toBe(""); expect(out[n].s.upfrontFee).toBe(0); }
  });

  it("tax, insurance and escrow are the as-closed scenario's, the same on both loans", () => {
    for (const [name, x] of Object.entries(out)) {
      if (!x.s) continue;
      expect(x.calc.refiMonthlyTotalSavings, name).toBeCloseTo(x.calc.refiPiMiSavings, 2);
      if (x.s.homeValue > 0) expect(x.state.refiAnnualIns, name).toBeCloseTo(x.closed.isRefi ? x.closed.refiAnnualIns : x.closed.annualIns, 2);
    }
    expect(out["cash-out file"].closed.refiAnnualIns).toBe(2256); // 0.25% of $900,000, not the blank page's $1,500
    const tx = out.Texas; // no California exemption, no California assessments
    expect(tx.state.refiAnnualTax).toBe(Math.round(600000 * tx.state.taxBaseRateOverride / 100));
    expect(tx.closed.fixedAssessments).toBe(0);
  });

  it("the ARM is named and marked, with the end of its fixed period and no invented cap", () => {
    const { s, r, state } = out["7/6 ARM jumbo"];
    expect(s.arm).toBe("7/6"); expect(r.warnings.join()).toMatch(/ARM \(7\/6\)/);
    expect(state.refiPrebuilt).toMatchObject({ on: true, arm: 1, armYears: 7, armEvery: 6, was: 1 });
    expect(state.refiCurrentRateType).toBe("Fixed"); // priced as fixed, never called it
    expect(armLabel(state.refiPrebuilt, s.closedDate, today)).toMatch(/^7\/6 ARM, fixed until [A-Z][a-z]+ 20\d\d$/);
    expect(armLabel(state.refiPrebuilt, s.closedDate, new Date(2045, 0, 1))).toBe("");
    for (const v of Object.values(state.refiPrebuilt)) expect(["number", "boolean"]).toContain(typeof v);
  });

  it("nothing is left unanswered, and saving and opening again changes no figure", async () => {
    for (const [name, x] of Object.entries(out)) {
      if (!x.s) continue;
      if (x.s.homeValue > 0) expect([x.state.ownsProperties, x.state.reos.length], name).toEqual([true, 1]);
      const e = createEngine(); e.load(x.state); const before = e.read().calc; e.reopen(); const after = e.read().calc;
      for (const k of ["refiNewLoanAmt", "refiPiMiSavings", "refiEstCashOut", "refiBreakevenMonths", "refiNewMI"]) expect(after[k], `${name} ${k}`).toBe(before[k]);
      expect(e.read().state.refiPrebuilt.on, name).toBe(true);
    }
  });
});

// One client, two closed loans, through the engine: the second home nine files
// later, and a purchase refinanced the same year. `old` = as saved before
// scenarios carried their file's id.
describe("one client with two closed loans", () => {
  const today = new Date("2026-12-24T10:00:00");
  const pairs = {
    "two homes": [closedFile({ propertyAddress: "123 Main St, Oakland, CA", salesPrice: 900000, downPct: 20 }, { funded_date: "2026-03-12", base_loan_amount: 720000, total_loan_amount: 720000, property_value: 900000 }),
      closedFile({ propertyAddress: "77 Oak Ave, Austin, TX", city: "Austin", propertyState: "Texas", salesPrice: 500000, downPct: 10, rate: 7.125 }, { funded_date: "2026-09-18", base_loan_amount: 450000, total_loan_amount: 450000, property_value: 500000 })],
    "bought, then refinanced": [closedFile({ propertyAddress: "123 Main St, Oakland, CA", rate: 7.25 }, { funded_date: "2026-04-10" }),
      closedFile({ propertyAddress: "123 Main St, Oakland, CA", isRefi: true, refiPurpose: "Rate/Term", refiHomeValue: 820000, salesPrice: undefined, downPct: undefined, refiCurrentBalance: 598000, rate: 6.5 }, { funded_date: "2026-10-16", purpose: "Refinance", base_loan_amount: 604000, total_loan_amount: 604000, property_value: 820000 })],
  };
  const others = Array.from({ length: 8 }, () => closedFile({ salesPrice: 650000 }, { base_loan_amount: 487500, total_loan_amount: 487500 }, { name: "Other Person", email: "other@example.com" }));
  const run = async (pair, list, rows = [], { prune = false, log = [] } = {}) => {
    vi.setSystemTime(today);
    const files = [pair[0], ...others, pair[1]], scen = rows.map((s) => ({ ...s }));
    const blank = createEngine().save(), e = createEngine();
    const results = await runPrebuild(list.map(([i, rebuild]) => ({ guid: `file-${i}`, client: i === 0 || i === 9 ? "c1" : "c2", rebuild, prune })), {
      deleteScenario: async (id) => { log.push(["delete", id]); scen.splice(scen.findIndex((s) => s.id === id), 1); },
      sleep: async () => {}, now: () => today.getTime(), fetchImport: async (g) => files[Number(g.slice(5))],
      fetchBookClients: async () => [{ id: "c1", name: "Sample Person", email: "sample@example.com" }, { id: "c2", name: "Other Person", email: "other@example.com" }],
      fetchScenarios: async (id) => scen.filter((s) => s.borrower_id === id), createScenario: async (s) => { const r = { id: `n${scen.length}`, ...s }; scen.push(r); log.push(["create", s.name]); return r; },
      updateScenario: async ({ id, ...u }) => { log.push(["update", id, structuredClone(u)]); Object.assign(scen.find((s) => s.id === id), u); },
      closedState: (p) => { const pf = normalizeArivePrefill(p.prefill); return withCurrentMortgage({ ...blank, ...sheetState(pf.isRefi ? "refi" : "purchase", null, 1), ...withAriveLoan(pf, p.loan), ...homeState(pf, null) }); },
      refiState: (p, closed) => ({ ...blank, ...sheetState("refi", null, 1), ...prebuiltRefiState(p, { today, closed, illustration: true }) }),
      compute: async (state) => { e.load(blank); e.load(state); return { calc: e.read().calc, state: e.save(), calcSummary: {} }; },
    });
    return { results, mine: scen.filter((s) => s.borrower_id === "c1") };
  };
  const correct = (mine, pair) => {
    expect(mine).toHaveLength(4); expect(new Set(mine.map((s) => s.name)).size).toBe(4);
    for (const p of pair) {
      const facts = loanFacts(p, today), refi = mine.filter((s) => s.name.startsWith(REFI_NAME) && refiIsOf(s.state_data, facts)), closed = mine.filter((s) => s.name.startsWith("As closed") && closedIsOf(s.state_data, facts));
      expect([refi.length, closed.length]).toEqual([1, 1]);
      expect(refi[0].name.replace(REFI_NAME, "")).toBe(closed[0].name.replace("As closed", ""));
      const { calc } = (() => { const e = createEngine(); e.load(closed[0].state_data); return e.read(); })();
      expect(refi[0].state_data.refiAnnualTax).toBe(Math.round(closed[0].state_data.isRefi ? closed[0].state_data.refiAnnualTax : calc.yearlyTax));
    }
  };
  const old = (s) => { const { prebuiltFrom: _p, ...state_data } = s.state_data; return { ...s, state_data }; };
  const pilot = (s) => { const { refiPrebuilt: _f, ...state_data } = old(s).state_data; return { ...s, state_data: { ...state_data, borrowerName: "Sample Person", transferTaxCity: "Not listed" }, updated_at: "2027-01-02T00:00:00Z", created_at: "2026-12-24T00:00:00Z" }; };
  const all = (rebuild) => Array.from({ length: 10 }, (_, i) => [i, rebuild]);

  it.each(Object.keys(pairs))("%s: any order, with and without rebuild, from nothing", async (name) => {
    for (const rebuild of [false, true]) for (const list of [all(rebuild), all(rebuild).reverse()]) correct((await run(pairs[name], list)).mine, pairs[name]);
  }, 120000);
  it.each(Object.keys(pairs))("%s: repairs the newer loan standing alone, and the two loans mixed up", async (name) => {
    const pair = pairs[name], [c0, r0] = (await run(pair, [[0, false]])).mine.map(old), [c9, r9] = (await run(pair, [[9, false]])).mine.map(old).map((s) => ({ ...s, id: `b${s.id}` }));
    const flows = [["newer alone", [c9, r9]], ["older alone", [c0, r0]], ["mixed", [c0, r9]], ["mixed the other way", [c9, r0]], ["mixed, unflagged, saved on open", [c0, pilot(r9)]]];
    for (const [what, rows] of flows) for (const list of [[[0, true], [9, true]], [[9, true], [0, true]]]) {
      const { mine, results } = await run(pair, list, rows); correct(mine, pair);
      expect(results.map((r) => r.error), what).toEqual([null, null]); expect(new Set(results.map((r) => r.pair)).size, what).toBe(2);
      for (const s of mine.filter((x) => x.name.startsWith(REFI_NAME))) expect(s.state_data.refiPrebuilt.sig, what).toBe(editSignature(s.state_data));
    }
  }, 120000);
});

// The loan officer corrected "As closed" from the closing statement (another
// loan amount), and an earlier batch, not knowing it, made a second one.
describe("an As closed corrected from its statement", () => {
  const today = new Date("2026-12-24T10:00:00");
  const files = {
    bought: closedFile({ propertyAddress: "123 Main St, Oakland, CA", salesPrice: 700000, downPct: 10, creditScore: 720 }, { funded_date: "2026-05-14", base_loan_amount: 630000, total_loan_amount: 630000, property_value: 700000 }),
    refinanced: closedFile({ propertyAddress: "123 Main St, Oakland, CA", isRefi: true, refiPurpose: "Rate/Term", refiHomeValue: 3500000, salesPrice: undefined, downPct: undefined, refiCurrentBalance: 2000000, rate: 6.25, loanType: "Jumbo" }, { funded_date: "2026-05-14", purpose: "Refinance", base_loan_amount: 2000000, total_loan_amount: 2000000, property_value: 3500000 }),
  };
  const run = async (file, rows, opts, other = null) => {
    vi.setSystemTime(today);
    const scen = structuredClone(rows), log = [], blank = createEngine().save(), e = createEngine(), all = { "file-a": file, "file-b": other };
    const results = await runPrebuild((other ? ["file-a", "file-b"] : ["file-a"]).map((guid) => ({ guid, client: "c1", ...opts })), {
      sleep: async () => {}, now: () => today.getTime(), fetchImport: async (g) => all[g], fetchBookClients: async () => [{ id: "c1", name: "Sample Person" }],
      fetchScenarios: async () => structuredClone(scen),
      createScenario: async (s) => { const r = { id: `n${scen.length}`, ...structuredClone(s) }; scen.push(r); log.push(["create", s.name]); return r; },
      updateScenario: async ({ id, ...u }) => { log.push(["update", id]); Object.assign(scen.find((s) => s.id === id), structuredClone(u)); },
      deleteScenario: async (id) => { log.push(["delete", id]); scen.splice(scen.findIndex((s) => s.id === id), 1); },
      closedState: (p) => { const pf = normalizeArivePrefill(p.prefill); return withCurrentMortgage({ ...blank, ...sheetState(pf.isRefi ? "refi" : "purchase", null, 1), ...withAriveLoan(pf, p.loan), ...homeState(pf, null) }); },
      refiState: (p, closed) => ({ ...blank, ...sheetState("refi", null, 1), ...prebuiltRefiState(p, { today, closed, illustration: true }) }),
      compute: async (state) => { e.load(blank); e.load(state); return { calc: e.read().calc, state: e.save(), calcSummary: {} }; },
    });
    return { results, scen, log };
  };
  /** The rows as they stand on the account: an unmarked, corrected original; the marked copy; the refinance named for the street. */
  const broken = async (file, loan) => {
    const { scen: [copy, refi] } = await run(file, [], {}), p = file.prefill;
    const { prebuiltFrom: _g, ...first } = copy.state_data;
    const settled = normalizeSettled({ isRefi: !!p.isRefi, price: p.salesPrice || 0, loan, due: 1000, date: "2026-05-13", rate: p.rate, loanType: p.loanType });
    const state = { ...first, ...settledTerms(settled) }; state.settled = stampSettled(settled, state);
    if (!p.isRefi) Object.assign(state, { annualIns: 3100, annualInsAuto: false });
    const e = createEngine(); e.load(state);
    const flat = p.isRefi ? { annualIns: 1500, refiAnnualIns: 1500 } : {}; // as the batch made it before the value-based estimate
    return [{ ...copy, id: "orig", name: "As closed", state_data: e.save() }, { ...copy, id: "copy", name: "As closed · 123 Main St", state_data: { ...copy.state_data, ...flat } }, { ...refi, id: "refi", name: `${REFI_NAME} · 123 Main St` }]
      .map((s) => { const { prebuiltFrom, ...rest } = s.state_data; return { ...s, borrower_id: "c1", state_data: s.id === "orig" ? rest : { ...rest, prebuiltFrom } }; });
  };
  it.each([["bought", 637500], ["refinanced", 2000600]])("%s: marks the original, rebuilds the one refinance from it, names the copy, creates nothing; prune removes that copy alone", async (which, loan) => {
    const file = files[which], rows = await broken(file, loan), { results: [r], scen, log } = await run(file, rows, { rebuild: true });
    expect(r.error).toBeNull(); expect(log).toEqual([["update", "orig"], ["update", "refi"]]);
    expect(r).toMatchObject({ closed: "exists", closedScenarioId: "orig", refi: "rebuilt", refiScenarioId: "refi", orphan: "copy", stamped: true, originalFrom: "statement", pair: "first", loanIndex: 1, closedAmountDiffers: { scenario: loan, file: file.loan.base_loan_amount } });
    const by = (id) => scen.find((s) => s.id === id), { prebuiltFrom, ...rest } = by("orig").state_data;
    expect(prebuiltFrom).toBe("file-a"); expect(rest).toEqual(rows[0].state_data); expect({ ...by("orig"), state_data: 0 }).toEqual({ ...rows[0], state_data: 0 }); // the mark and nothing else
    expect(by("refi").name).toBe(REFI_NAME); expect(by("refi").state_data).toMatchObject({ refiOriginalAmount: loan, refiClosedDate: "2026-05-13", ...(which === "bought" ? { refiAnnualIns: 3100 } : {}) });
    expect(by("copy")).toEqual(rows[1]);
    const cut = await run(file, scen, { rebuild: true, prune: true });
    expect(cut.log).toEqual([["update", "refi"], ["delete", "copy"]]); expect(cut.results[0]).toMatchObject({ orphan: "copy", deleted: ["copy"] }); expect(cut.scen.map((s) => s.name)).toEqual(["As closed", REFI_NAME]);
    const after = await run(file, cut.scen, {}); expect(after.log).toEqual([]); expect(after.results[0]).toMatchObject({ closed: "exists", refi: "exists", originalFrom: "statement" }); expect(after.results[0].orphan).toBeUndefined();
  }, 60000);
  it("with neither flag it marks the original and reports; an edited copy is never an orphan", async () => {
    const rows = await broken(files.bought, 637500), { results: [r], log } = await run(files.bought, rows, {});
    expect(log).toEqual([["update", "orig"]]); expect(r.orphan).toBe("copy"); expect(r.warnings.join()).toMatch(/rebuild=1/);
    rows[1].state_data.processingFee = 1; const q = await run(files.bought, rows, { rebuild: true, prune: true });
    expect(q.log.some(([k]) => k === "delete")).toBe(false); expect(q.results[0].warnings.join()).toMatch(/processingFee/);
  }, 60000);
  it("two real loans at one rate and nearly one amount stay two pairs, prune or not", async () => {
    const other = closedFile({ ...files.bought.prefill, propertyAddress: "77 Oak Ave, Oakland, CA" }, { ...files.bought.loan, funded_date: "2026-05-20", base_loan_amount: 632000, total_loan_amount: 632000 });
    const first = await run(files.bought, [], {}, other), again = await run(files.bought, first.scen, { rebuild: true, prune: true }, other);
    expect(again.log.every(([k]) => k === "update")).toBe(true); expect(again.results.map((r) => [r.orphan, r.pair])).toEqual([[undefined, "first"], [undefined, "second"]]);
    expect(again.scen.map((s) => s.name)).toEqual(["As closed", REFI_NAME, "As closed · 77 Oak Ave", `${REFI_NAME} · 77 Oak Ave`]);
    // The first corrected and unmarked, and only the second file run: it is not the second's.
    const rows = await broken(files.bought, 637500), solo = await run(other, [rows[0]], { rebuild: true });
    expect(solo.results[0]).toMatchObject({ closed: "created", pair: "second" }); expect(solo.scen[0]).toEqual(rows[0]);
  }, 60000);
  it("a copy reads as built after it is opened and saved over another file", async () => {
    const rows = await broken(files.bought, 637500), e = createEngine(); e.load(rows[2].state_data); e.load(rows[1].state_data);
    expect(closedEdits(e.save(), rows[1].state_data)).toEqual([]);
  }, 60000);
});

// A cash-out refinance on a rental, imported before the import read who lives
// there, with its closing statement applied since.
describe("an As closed that says primary home where the file does not", () => {
  const today = new Date("2026-12-24T10:00:00");
  const file = closedFile({ propertyAddress: "123 Main St, Oakland, CA", isRefi: true, loanPurpose: "Refi Cash-Out", refiPurpose: "Cash-Out", refiHomeValue: 800000, salesPrice: undefined, downPct: undefined, refiCurrentBalance: 500000 },
    { funded_date: "2026-05-14", purpose: "Refinance", base_loan_amount: 500000, total_loan_amount: 500000, property_value: 800000, occupancy: "Investment Property" });
  const run = async (rows, opts, payload = file) => {
    vi.setSystemTime(today);
    const scen = structuredClone(rows), log = [], blank = createEngine().save(), e = createEngine();
    const [r] = await runPrebuild([{ guid: "file-a", client: "c1", ...opts }], {
      sleep: async () => {}, now: () => today.getTime(), fetchImport: async () => payload, fetchBookClients: async () => [{ id: "c1", name: "Sample Person" }], fetchScenarios: async () => structuredClone(scen),
      createScenario: async (s) => { const x = { id: `n${scen.length}`, ...structuredClone(s) }; scen.push(x); return x; },
      updateScenario: async ({ id, ...u }) => { log.push([id, Object.keys(u)]); Object.assign(scen.find((s) => s.id === id), structuredClone(u)); },
      closedState: (p) => { const pf = normalizeArivePrefill(p.prefill); return withCurrentMortgage({ ...blank, ...sheetState("refi", null, 1), ...withAriveLoan(pf, p.loan), ...homeState(pf, null) }); },
      refiState: (p, closed) => ({ ...blank, ...sheetState("refi", null, 1), ...prebuiltRefiState(p, { today, closed, illustration: true }) }),
      compute: async (state) => { e.load(blank); e.load(state); return { calc: e.read().calc, state: e.save(), calcSummary: { loanPurpose: state.loanPurpose, k: 1 } }; },
    });
    return { r, scen, log };
  };
  const L = (section, description, debit, credit = null) => ({ section, description, debit, credit });
  const { statement } = statementFromReading({ kind: "settlement_statement", estimated: false, settlement_date: "2026-05-13", sale_price: null, loan_amount: 500000, due_from_buyer: null, due_to_buyer: 96100,
    lines: [L("Loan", "Loan Amount", null, 500000), L("Payoffs", "Payoff of First Mortgage Loan to Sample Bank", 400000), L("Title Charges", "Title - Escrow Fee", 1500), L("Loan Charges", "Underwriting Fee", 900), L("Miscellaneous", "Homeowner's Insurance Premium", 1500)] }, "", { isRefi: true });
  /** As the batch made the row then: a primary home, with or without the statement. */
  const oldRow = async (settle) => {
    const { scen } = await run([], {}, { ...file, loan: { ...file.loan, occupancy: "" } }), e = createEngine();
    e.load(scen[0].state_data);
    if (settle) { const { state, calc } = e.read(); e.patch(planPatch(buildPlan(statement, { isRefi: true, loanType: state.loanType, monthlyNow: {} }), statement, Object.fromEntries(CURRENT_KEYS.map((k) => [k, state[k]])), { exemption: calc.exemption || 0 })); }
    return { ...scen[0], state_data: { ...e.save(), prebuiltFrom: "file-a" }, borrower_id: "c1" };
  };
  it("a new import is the rental, cash-out, at the rental's limit", async () => {
    const { r, scen } = await run([], {}), e = createEngine(); e.load(scen[0].state_data);
    expect(scen[0].state_data).toMatchObject({ loanPurpose: "Refi Investment", refiPurpose: "Cash-Out" });
    expect(e.read().calc).toMatchObject({ refiMaxLtv: 0.75, isInvestment: true }); expect(r.occupancyFixed).toBeUndefined();
  }, 60000);
  it.each([["as built", false], ["with its statement applied", true]])("%s: a rebuild sets the purpose and nothing else", async (_, settle) => {
    const row = await oldRow(settle); expect(row.state_data.loanPurpose).toBe("Refi Cash-Out"); expect(!!row.state_data.settled).toBe(settle);
    const { r, scen, log } = await run([row], { rebuild: true });
    expect(r).toMatchObject({ error: null, closed: "exists", occupancyFixed: true }); expect(log).toEqual([[row.id, ["state_data", "calc_summary"]]]);
    expect(scen[0]).toEqual({ ...row, state_data: { ...row.state_data, loanPurpose: "Refi Investment" }, calc_summary: { ...row.calc_summary, loanPurpose: "Refi Investment" } });
    expect(scen[1].state_data.loanPurpose).toBe("Refi Investment");
    const again = await run(scen, { rebuild: true }); expect(again.r.occupancyFixed).toBeUndefined(); expect(again.scen[0]).toEqual(scen[0]);
  }, 60000);
  it("never without rebuild, on a row somebody changed or shared, or where the file says primary", async () => {
    const row = await oldRow(true), same = async (x, opts, payload) => { const { r, scen } = await run([x], opts, payload); expect(scen[0]).toEqual(x); expect(r.occupancyFixed).toBeUndefined(); return r.warnings.join(); };
    await same(row, {}); await same(row, { rebuild: true }, { ...file, loan: { ...file.loan, occupancy: "Primary" } });
    expect(await same({ ...row, state_data: { ...row.state_data, creditScore: 701 } }, { rebuild: true })).toMatch(/left alone.*creditScore/);
    expect(await same({ ...row, borrower_visibility: "visible" }, { rebuild: true })).toMatch(/shown to the client/);
  }, 60000);
});

// Made-up files whose closing statement says when interest starts, and homes
// nobody lives in all year.
describe.each(["2026-12-24", "2028-03-15"])("the first payment and who lives there, on %s", (on) => {
  const make = (t) => {
    const at = (months, d) => iso(new Date(t.getFullYear(), t.getMonth() - months, d));
    const f = (closed, pf, loan) => closedFile({ salesPrice: 800000, downPct: 25, ...pf }, { funded_date: closed, ...loan });
    return {
      credit: f(at(5, 3)), "none, on the 1st": f(at(5, 1)), "paid to the end": f(at(5, 1)), "no statement": f(at(5, 1)), "credit over new year": f(`${t.getFullYear() - 1}-12-02`),
      "second home": f(at(5, 10), { loanPurpose: "Purchase 2nd Home" }, { occupancy: "second home" }),
      investment: f(at(5, 10), { loanPurpose: "Purchase Investment" }, { occupancy: "investment property" }),
      "investment refinance": f(at(5, 10), { isRefi: true, loanPurpose: "Refi Rate/Term", refiPurpose: "Rate/Term", refiHomeValue: 800000, salesPrice: undefined, downPct: undefined, refiCurrentBalance: 600000 }, { purpose: "Refinance", occupancy: "investment property" }),
      "second home over 90%": f(at(2, 10), { loanPurpose: "Purchase 2nd Home", salesPrice: 700000, downPct: 5, creditScore: 720 }, { occupancy: "second home", base_loan_amount: 665000, total_loan_amount: 665000, property_value: 700000 }),
    };
  };
  const interest = { credit: -410.25, "none, on the 1st": 0, "paid to the end": 3300, "credit over new year": -190 };
  let out, today;
  beforeAll(async () => {
    const all = make(new Date(`${on}T10:00:00`)), nameOf = (p) => Object.keys(all).find((k) => JSON.stringify(all[k]) === JSON.stringify(p));
    // Two files are the same but for their statement: told apart by turn.
    let i = 0; const names = Object.keys(all);
    ({ out, today } = await batch(on, { make, asClosed: (p) => {
      const name = names[i]; i += 1; expect(nameOf(p)).toBeTruthy();
      if (interest[name] === undefined) return {};
      const settled = normalizeSettled({ isRefi: false, price: 800000, loan: 600000, due: 1000, date: p.loan.funded_date, rate: p.prefill.rate, loanType: "Conventional", interest: interest[name] });
      const state = settledTerms(settled); return { ...state, settled: stampSettled(settled, { ...p.prefill, ...state }) };
    } }));
    if (process.env.PRINT) console.log([on, ...Object.entries(out).map(([n, x]) => [line(n, x), x.r.firstPayment, x.r.firstPaymentFrom, x.state.loanPurpose])].join("\n"));
  });
  it("the balance, payoff and result follow the statement's first payment", () => {
    for (const [name, { s, state, calc, r }] of Object.entries(out)) {
      const early = interest[name] <= 0 ? 1 : 0, h = byHand(state, s, today, early), [y, m] = s.closedDate.split("-").map(Number);
      expect([r.error, r.firstPayment, r.firstPaymentFrom], name).toEqual([null, iso(new Date(y, m + 1 - early, 1)), early ? "interest credit" : "standard"]);
      expect(s.estBalance, name).toBeCloseTo(h.now, 1); expect(calc.refiPayoffBalance, name).toBeCloseTo(h.principal, 1); expect(calc.refiPayoffAmount, name).toBeCloseTo(h.payoff, 1);
      expect(Number(state.reos[0].mortgageBalance), name).toBeCloseTo(h.now, -1); // the property row agrees with the screen
    }
    expect(out.credit.s.estBalance).toBeLessThan(out["no statement"].s.estBalance);
    expect(out["paid to the end"].s.estBalance).toBe(out["no statement"].s.estBalance);
  });
  it("a second home and a rental stay that, with no primary home exemption", () => {
    for (const [name, purpose, limit] of [["second home", "Refi 2nd Home", 0.9], ["investment", "Refi Investment", 0.75], ["investment refinance", "Refi Investment", 0.75], ["credit", "Refi Rate/Term", 0.95]]) {
      const { state, calc, r } = out[name];
      expect([state.loanPurpose, state.refiPurpose, calc.refiMaxLtv], name).toEqual([purpose, "Rate/Term", limit]);
      if (purpose !== "Refi Rate/Term") { expect(calc.refiTax ?? null, name).toBeNull(); expect(calc.isInvestment, name).toBe(purpose === "Refi Investment"); }
      expect(/limit for/.test(r.warnings.join()), name).toBe(purpose !== "Refi Rate/Term" && calc.refiNewLTV * 100 > limit * 100 + 0.005);
    }
    expect(out["second home"].s.newRate).toBe(out.credit.s.newRate); // the client's own rate less 0.5%, nothing added
    expect(out["second home over 90%"].r.warnings.join()).toMatch(/over the 90% limit for a second home/);
  });
});

describe("what a person does next", () => {
  it("typing a rate ends the illustration and keeps the 80% rule; the as-closed tax and insurance carry over", async () => {
    const { out } = await batch("2026-12-24", { asClosed: { annualIns: 2150, annualInsAuto: false, taxBaseRateOverride: 1.31, taxRateLocked: false, includeEscrow: false } });
    const x = out["conv 80%"];
    expect(x.state.refiAnnualIns).toBe(2150); expect(x.state.refiAnnualTax).toBe(Math.round((1000000 - 7000) * 0.0131 + x.closed.fixedAssessments));
    expect([x.state.refiCurEscrowTax, x.state.refiNewEscrowTax, x.state.refiNewEscrowIns]).toEqual([false, false, false]);
    const e = createEngine(); e.load(x.state); e.set("rate", 5.875);
    const { state, calc } = e.read();
    expect(state.refiPrebuilt.on).toBe(false); expect(calc.refiNewMI).toBe(0);
    e.set("rate", x.state.rate); expect(e.read().state.refiPrebuilt.on).toBe(false);
  });
});
