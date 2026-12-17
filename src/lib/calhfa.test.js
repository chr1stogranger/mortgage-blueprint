import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { calhfaBaseType, calhfaChecks, calhfaFeeCap, calhfaIncomeLimit, calhfaMinDown, calhfaOption, calhfaRateFor, dpaCredit, dpaOwedAt, dpaPaths, loanTypeLabel, normalizeDpa, parseCalhfaRates, pmt } from "./calhfa.js";

const html = fs.readFileSync(path.join(__dirname, "fixtures/calhfa-rates-2026-12-11.html"), "utf8");
const rates = parseCalhfaRates(html);
const near = (a, b, d = 1) => expect(Math.abs(a - b)).toBeLessThanOrEqual(d);

describe("CalHFA rate page", () => {
  it("reads every first loan and the subordinate rates off the saved page (2026-12-11)", () => {
    expect(rates.asOf).toMatch(/December 11 2026/);
    const r = rates.rates;
    expect(r["CalHFA Conventional (No CalHFA DPA)"]).toEqual({ std: 7, li: 6.875 });
    expect(r["CalHFA Conventional (with CalHFA DPA)"]).toEqual({ std: 7.25, li: 7 });
    expect(r["CalPLUS Access Conventional"]).toEqual({ std: 7.625, li: null });
    expect(r["CalPLUS Conventional with 2% Zero Interest Program"]).toEqual({ std: 7.875, li: 7.75 });
    expect(r["CalPLUS Conventional with 3% Zero Interest Program"]).toEqual({ std: 8.5, li: 8 });
    expect(r["CalHFA FHA"].std).toBe(6.625);
    expect(r["CalPLUS Access FHA"].std).toBe(7.25);
    expect(r["CalPLUS FHA with 2% Zero Interest Program"].std).toBe(7.625);
    expect(r["CalPLUS FHA with 3% Zero Interest Program"].std).toBe(null); // N/A
    expect(r["MyHome Assistance Program"].std).toBe(1);
    expect(r["MyAccess Assistance Program"].std).toBe(1);
  });
  it("answers null for a page it does not recognize, never a guess", () => {
    expect(parseCalhfaRates("<html><body>Maintenance</body></html>")).toBe(null);
    expect(parseCalhfaRates("")).toBe(null);
  });
});

// The mockup's sample: $600,000 conventional purchase, $16,000 of other
// closing costs and prepaids, 2.25 points of borrower-paid comp.
const sample = { loanType: "Conventional", price: 600000, otherCosts: 16000, compPct: 2.25, rates };
const byKey = (list) => Object.fromEntries(list.map((p) => [p.key, p]));

describe("paths", () => {
  const P = byKey(dpaPaths(sample));
  it("sizes the first loan at 97% and the comp on it", () => {
    expect(P.none.loan).toBe(582000);
    expect(P.none.comp).toBe(13095);
    expect(P.none.costs).toBe(29095);
  });
  it("MyHome is 3% of the price; ZIP and MyAccess are a percent of the first loan, not of the down payment", () => {
    expect(P.mh.myHome.amount).toBe(18000);
    expect(P.z2.extraLoan.amount).toBe(11640);
    expect(P.z3.extraLoan.amount).toBe(17460);
    expect(P.acc.extraLoan.amount).toBe(14550);
  });
  it("cash to bring on each path (the mockup's figures)", () => {
    expect(P.none.cash).toBe(47095);
    expect(P.mh.cash).toBe(29095);
    expect(P.acc.cash).toBe(14545);
    expect(P.z2.cash).toBe(17455);
    expect(P.z3.cash).toBe(11635);
  });
  it("posted rates and principal-and-interest payments", () => {
    expect(P.z2.rate).toBe(7.875);
    near(P.none.payment, 3872);
    near(P.mh.payment, 3970);
    near(P.z2.payment, 4220);
    near(P.z3.payment, 4475);
  });
  it("ZIP pays closing costs only: without the comp, $1,460 of the 3% ZIP goes unused", () => {
    const Q = byKey(dpaPaths({ ...sample, compPct: null, compAmt: 0 }));
    expect(Q.z3.extraLoan.used).toBe(16000);
    expect(Q.z3.extraLoan.unused).toBe(1460);
    expect(Q.z3.cash).toBe(0);
  });
  it("low income takes the LI column where CalHFA posts one, else the standard rate", () => {
    const L = byKey(dpaPaths({ ...sample, li: true }));
    expect(L.mh.rate).toBe(7);
    expect(L.acc.rate).toBe(7.625);
    expect(L.acc.li).toBe(false);
  });
  it("FHA: 96.5% plus the financed upfront premium, MyHome 3.5%, 3% ZIP not posted", () => {
    const F = byKey(dpaPaths({ ...sample, loanType: "FHA" }));
    near(F.mh.loan, 579000 * 1.0175, 0.01);
    expect(F.mh.myHome.amount).toBe(21000);
    expect(F.z3.available).toBe(false);
    expect(F.none.rate).toBe(6.625);
  });
  it("no rates: the help and cash still work, the rate and payment are blank", () => {
    const N = byKey(dpaPaths({ ...sample, rates: null }));
    expect(N.z2.cash).toBe(17455);
    expect(N.z2.rate).toBe(null);
    expect(N.z2.payment).toBe(null);
  });
  it("never gives cash back: help stops at what is owed", () => {
    const C = byKey(dpaPaths({ ...sample, credits: 25000 }));
    expect(C.z3.cash).toBe(0);
    expect(C.z3.help).toBe(C.z3.down + C.z3.costs - 25000);
  });
});

describe("owed back", () => {
  const P = byKey(dpaPaths(sample));
  it("simple interest on MyHome and MyAccess, none on ZIP", () => {
    expect(dpaOwedAt(P.mh, 7).total).toBeCloseTo(19260, 6);
    expect(dpaOwedAt(P.z2, 5)).toEqual({ myHome: 18900, extra: 11640, total: 30540 });
    expect(dpaOwedAt(P.acc, 10).extra).toBeCloseTo(16005, 6);
  });
  it("without the posted rate, interest-bearing help owes null; ZIP still owes its principal", () => {
    const N = byKey(dpaPaths({ ...sample, rates: null }));
    expect(dpaOwedAt(N.z2, 5)).toEqual({ myHome: null, extra: 11640, total: null });
  });
});

describe("checks", () => {
  const base = { state: "California", county: "Alameda County", purpose: "Purchase Primary", firstTime: true, loanType: "Conventional", propType: "Single Family", incomeAnnual: 165000, liLimit: 139760, score: 712, dti: 41 };
  const get = (o, k) => calhfaChecks({ ...base, ...o }).find((c) => c.key === k);
  it("county limit, any spelling", () => {
    expect(calhfaIncomeLimit("Alameda County")).toBe(322000);
    expect(calhfaIncomeLimit("los angeles")).toBe(214000);
    expect(calhfaIncomeLimit("Nowhere")).toBe(null);
    expect(get({}, "income").ok).toBe(true);
    expect(get({ incomeAnnual: 330000 }, "income").ok).toBe(false);
  });
  it("score floor 680, 660 at or under 80% of area median; FHA 640", () => {
    expect(get({ score: 670 }, "score").ok).toBe(false);
    expect(get({ score: 670, incomeAnnual: 120000 }, "score").ok).toBe(true);
    expect(get({ score: 645, loanType: "FHA" }, "score").ok).toBe(true);
  });
  it("DTI 45%, 50% from a 700 score", () => {
    expect(get({ dti: 48, score: 690 }, "dti").ok).toBe(false);
    expect(get({ dti: 48 }, "dti").ok).toBe(true);
  });
  it("unanswered first-time buyer needs an answer; 2-4 units fail", () => {
    expect(get({ firstTime: null }, "fthb").ok).toBe(null);
    expect(get({ propType: "2-Unit" }, "unit").ok).toBe(false);
    expect(get({ propType: "Single Family with ADU" }, "unit").ok).toBe(true);
  });
});

describe("fee cap and the applied credit", () => {
  it("2.25 points leaves $4,365 under the 3% cap", () => {
    const c = calhfaFeeCap(582000, 13095);
    expect(c.cap).toBe(17460);
    expect(c.left).toBe(4365);
    expect(calhfaFeeCap(80000, 0).cap).toBe(3000);
  });
  it("the applied path is a credit toward closing; nothing when off", () => {
    const input = { loanType: "Conventional", price: 600000, otherCosts: 16000, compPct: 2.25 };
    expect(dpaCredit({ on: true, applied: "z2" }, input).total).toBe(29640);
    expect(dpaCredit({ on: false, applied: "z2" }, input)).toBe(null);
    expect(dpaCredit({ on: true, applied: null }, input)).toBe(null);
  });
  it("normalizes a saved value", () => {
    expect(normalizeDpa(null)).toEqual({ on: false, pick: null, applied: null, years: 7 });
    expect(normalizeDpa({ on: 1, pick: "z9", applied: "none", years: 99 })).toEqual({ on: true, pick: null, applied: "none", years: 7 });
  });
  it("payment math", () => { near(pmt(100000, 6), 599.55, 0.01); });
});

describe("VA first (Government handbook 2025-05-05)", () => {
  it("reads CalHFA VA off the rate page: 6.625% on 2026-12-11", () => {
    expect(rates.rates["CalHFA VA"].std).toBe(6.625);
  });
  it("100% of price plus the funding fee; MyHome 3% only, same first-loan rate", () => {
    const ps = dpaPaths({ loanType: "VA", price: 600000, otherCosts: 15000, compAmt: 0, rates, vaFfRate: 0.0215 });
    expect(ps.map((p) => p.key)).toEqual(["none", "mh"]);
    const [none, mh] = ps;
    expect(mh.base).toBe(600000);
    expect(mh.loan).toBe(612900);
    expect(mh.down).toBe(0);
    expect(mh.myHome.amount).toBe(18000);
    // $0 down: MyHome covers the $15,000 of costs, no more (no cash back).
    expect(mh.myHome.used).toBe(15000);
    expect(mh.cash).toBe(0);
    expect(none.cash).toBe(15000);
    expect(mh.rate).toBe(6.625);
    expect(none.rate).toBe(6.625);
    // CLTV leaves out the financed funding fee: 100% + 3%.
    near(mh.cltv, 1.03, 0.0001);
  });
  it("an exempt veteran has no funding fee", () => {
    expect(dpaPaths({ loanType: "VA", price: 500000, otherCosts: 10000, compAmt: 0, vaFfRate: 0 })[1].loan).toBe(500000);
  });
  it("applied: the Blueprint's own loan, base worked back out of it", () => {
    const c = dpaCredit({ on: true, applied: "mh" }, { loanType: "VA", price: 600000, otherCosts: 12000, compAmt: 0, loanActual: 612900, downActual: 0, vaFfRate: 0.0215 });
    expect(c.total).toBe(12000);
    expect(c.extra).toBe(0);
  });
  it("checks: 640 score, the FHFA limit on the base loan, part-used entitlement", () => {
    const chk = (o) => calhfaChecks({ state: "California", county: "Alameda", purpose: "Purchase Primary", firstTime: true, loanType: "VA", propType: "Single Family", incomeAnnual: 150000, liLimit: 100000, score: 650, dti: 40, price: 900000, loanLimit: 1249125, ...o });
    const get = (o, k) => chk(o).find((c) => c.key === k);
    expect(get({}, "loan").ok).toBe(true);
    expect(get({}, "score").ok).toBe(true);
    expect(get({ score: 630 }, "score").ok).toBe(false);
    expect(get({}, "limit").ok).toBe(true);
    expect(get({ price: 1300000 }, "limit").ok).toBe(false);
    expect(get({ loanLimit: null }, "limit").ok).toBe(null);
    expect(get({}, "ent")).toBe(undefined);
    expect(get({ vaDownNeeded: 25000 }, "ent").ok).toBe(false);
    expect(chk({ loanType: "Conventional" }).find((c) => c.key === "limit")).toBe(undefined);
  });
});

describe("CalHFA as a loan type", () => {
  const on = (applied) => ({ dpa: { on: true, applied }, isRefi: false, state: "California" });
  const rates = { ok: true, rates: { "CalHFA Conventional (No CalHFA DPA)": { std: 7, li: 6.875 }, "CalHFA Conventional (with CalHFA DPA)": { std: 7.25, li: 7 }, "CalPLUS FHA with 3% Zero Interest Program": { std: null, li: null } } };
  it("names the loan and reads the name back", () => {
    expect(loanTypeLabel({ ...on("mh"), loanType: "FHA" })).toBe("CalHFA FHA");
    expect(loanTypeLabel({ ...on(null), loanType: "FHA" })).toBe("FHA");
    expect(calhfaBaseType("CalHFA Conventional")).toBe("Conventional");
    expect(calhfaBaseType("Conventional")).toBe(null);
    expect(calhfaBaseType("CalHFA Jumbo")).toBe(null);
  });
  it("is only a California purchase on a Conventional, FHA or VA first", () => {
    expect(calhfaOption({ ...on("none"), loanType: "Conventional" })).toBe("none");
    expect(calhfaOption({ ...on("mh"), loanType: "Jumbo" })).toBe(null);
    expect(calhfaOption({ ...on("mh"), loanType: "FHA", isRefi: true })).toBe(null);
    expect(calhfaOption({ ...on("mh"), loanType: "FHA", state: "Oregon" })).toBe(null);
    expect(calhfaOption({ ...on("z3"), loanType: "VA" })).toBe("mh");
  });
  it("each option has its own posted rate; N/A or not loaded is null", () => {
    expect(calhfaRateFor(rates, "Conventional", "none")).toBe(7);
    expect(calhfaRateFor(rates, "Conventional", "mh")).toBe(7.25);
    expect(calhfaRateFor(rates, "Conventional", "mh", true)).toBe(7);
    expect(calhfaRateFor(rates, "FHA", "z3")).toBe(null);
    expect(calhfaRateFor({ ok: false }, "Conventional", "mh")).toBe(null);
  });
  it("3% down to the conforming limit, 5% on a high balance loan", () => {
    expect(calhfaMinDown("Conventional", 600000, 832750)).toBe(3);
    expect(calhfaMinDown("Conventional", 900000, 832750)).toBe(5);
    expect(calhfaMinDown("FHA", 900000, 832750)).toBe(3.5);
    expect(dpaPaths({ loanType: "Conventional", price: 900000, otherCosts: 0, confLimit: 832750 })[0].loan).toBe(855000);
  });
  it("prepaid interest follows each option's own rate", () => {
    const [none, mh] = dpaPaths({ loanType: "Conventional", price: 600000, otherCosts: 20000, rates, prepaidInt: 1450, prepaidRate: 7.25 });
    expect(mh.costs).toBe(20000);
    expect(none.costs).toBeCloseTo(19950, 6);
  });
});
