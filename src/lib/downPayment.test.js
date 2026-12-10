import { describe, it, expect } from "vitest";
import {
  normalizeDownOpt, downOptApplies, downOptions, defaultAlt, downPath, downCompare,
  downBreakeven, downCrossover, extraDownEarns, deductibleShare, breakevenText, downOptView, stockSale, stockKept,
} from "./downPayment.js";

const PRICE = 850000;
const pmiRateFor = (ltv) => (ltv > 0.90 ? 0.0045 : ltv > 0.85 ? 0.0030 : 0.0019);
const path = (downPct, extra = {}) => downPath({ price: PRICE, downPct, rate: 6.5, termYears: 30, ...extra });

describe("normalizeDownOpt", () => {
  it("starts with no market return and a 10 year timeframe", () => {
    expect(normalizeDownOpt(null)).toEqual({ on: false, ret: null, years: 10, alt: null, rates: {}, more: false, stock: { on: false, value: null, basis: null, term: "long", pick: { on: false, value: null, basis: null } } });
  });
  it("keeps a picked return of 0 and drops a bad typed rate", () => {
    const v = normalizeDownOpt({ on: 1, ret: 0, years: 99, alt: "10", rates: { 5: 6.875, 10: -1, 15: "abc" } });
    expect(v).toEqual({ on: true, ret: 0, years: 30, alt: 10, rates: { 5: 6.875 }, more: false, stock: { on: false, value: null, basis: null, term: "long", pick: { on: false, value: null, basis: null } } });
  });
});

describe("options", () => {
  it("is conventional and jumbo only", () => {
    expect(downOptApplies("Conventional")).toBe(true);
    expect(downOptApplies("Jumbo")).toBe(true);
    expect(downOptApplies("FHA")).toBe(false);
  });
  it("adds the Blueprint's own down payment to the standard five", () => {
    expect(downOptions(20)).toEqual([5, 10, 15, 20, 25]);
    expect(downOptions(12.5)).toEqual([5, 10, 12.5, 15, 20, 25]);
  });
  it("compares with the next step down, or up from the bottom", () => {
    expect(defaultAlt(20, [5, 10, 15, 20, 25])).toBe(15);
    expect(defaultAlt(5, [5, 10, 15, 20, 25])).toBe(10);
  });
});

describe("downPath", () => {
  it("amortizes the loan to zero at the standard payment", () => {
    const p = path(20);
    expect(p.loan).toBe(680000);
    expect(p.pi).toBeCloseTo(4298.06, 1);
    expect(p.bals[359]).toBeLessThan(1);
    expect(p.pmi).toBe(0);
    expect(p.pmiOffMonth).toBe(0);
  });
  it("charges PMI under 20% down until the loan reaches 78% of the price", () => {
    const p = path(10, { pmiRateFor });
    expect(p.pmi).toBeCloseTo((765000 * 0.003) / 12, 2);
    expect(p.pmiOffMonth).toBeGreaterThan(0);
    expect(p.bals[p.pmiOffMonth - 2]).toBeLessThanOrEqual(PRICE * 0.78 + 1);
    expect(p.bals[p.pmiOffMonth - 3]).toBeGreaterThan(PRICE * 0.78);
  });
  it("takes PMI off sooner when the home appreciates, never before two years", () => {
    const flat = path(10, { pmiRateFor });
    const up = path(10, { pmiRateFor, appreciation: 4 });
    expect(up.pmiOffMonth).toBeLessThan(flat.pmiOffMonth);
    expect(up.pmiOffMonth).toBeGreaterThan(24);
  });
  it("takes the year's tax savings off the monthly cost", () => {
    const p = path(20, { taxFor: () => 6000 });
    expect(p.cost[0]).toBeCloseTo(p.pi - 500, 6);
    expect(p.taxYr[0]).toBe(6000);
  });
});

describe("downBreakeven", () => {
  it("is the loan's own rate, compounded over the year, when there is no PMI and no tax", () => {
    // Paying a 6.5% loan down earns 6.5%. Investing the same dollars at 6.5%
    // ties, every year.
    const be = downBreakeven(path(10), path(20), 10);
    expect(be.kind).toBe("value");
    const yearly = (Math.pow(1 + 6.5 / 1200, 12) - 1) * 100; // 6.5% charged monthly = 6.70% a year
    expect(be.ret).toBeCloseTo(yearly, 2);
    expect(downBreakeven(path(10), path(20), 25).ret).toBeCloseTo(yearly, 2);
  });
  it("is higher with PMI, and the gap is zero at it", () => {
    const lo = path(10, { pmiRateFor }), hi = path(20, { pmiRateFor });
    const be = downBreakeven(lo, hi, 10);
    expect(be.ret).toBeGreaterThan(6.5);
    expect(Math.abs(downCompare(lo, hi, { ret: be.ret })[9].gap)).toBeLessThan(1);
  });
  it("is higher still when the gains are taxed", () => {
    const lo = path(10, { pmiRateFor }), hi = path(20, { pmiRateFor });
    const plain = downBreakeven(lo, hi, 10).ret;
    const taxed = downBreakeven(lo, hi, 10, { gainTaxFor: (g) => g * 0.2 }).ret;
    expect(taxed).toBeGreaterThan(plain);
  });
  it("is lower when appreciation takes PMI off sooner", () => {
    const flat = downBreakeven(path(10, { pmiRateFor }), path(20, { pmiRateFor }), 10).ret;
    const up = downBreakeven(path(10, { pmiRateFor, appreciation: 4 }), path(20, { pmiRateFor, appreciation: 4 }), 10).ret;
    expect(up).toBeLessThan(flat);
  });
  it("says so when no return in range ties the paths", () => {
    const lo = path(10, { pmiRateFor: () => 0.2 }), hi = path(20);
    expect(downBreakeven(lo, hi, 1).kind).toBe("none");
    expect(breakevenText({ kind: "none", ret: 30 })).toBe("Over 30%");
    expect(breakevenText({ kind: "value", ret: 7.234 })).toBe("7.2%");
  });
});

describe("downCompare", () => {
  it("starts both paths with the same cash", () => {
    const lo = path(10), hi = path(20);
    const y1 = downCompare(lo, hi, { ret: 0 })[0];
    // At 0% nothing grows: investments are the cash kept less the dearer payment's 12 months.
    expect(y1.hi.invest).toBeCloseTo((lo.pi - hi.pi) * 12, 2);
    expect(y1.lo.invest).toBeCloseTo(85000, 2);
  });
  it("gives the home the same value on both paths", () => {
    const rows = downCompare(path(10, { appreciation: 3 }), path(20, { appreciation: 3 }), { ret: 8 });
    expect(rows[9].value).toBeCloseTo(PRICE * Math.pow(1.03, 10), 2);
    expect(rows[9].lo.equity - rows[9].hi.equity).toBeCloseTo(rows[9].hi.bal - rows[9].lo.bal, 6);
  });
  it("finds the year the smaller down payment pulls ahead", () => {
    const lo = path(10, { pmiRateFor }), hi = path(20, { pmiRateFor });
    const x = downCrossover(downCompare(lo, hi, { ret: 9 }));
    expect(x).toBeGreaterThan(1);
    expect(x).toBeLessThan(30);
    expect(downCrossover(downCompare(lo, hi, { ret: 3 }))).toBe(null);
  });
});

describe("extraDownEarns", () => {
  it("is about the loan's rate with no PMI, and more while PMI is on", () => {
    const plain = extraDownEarns(path(10), path(20));
    expect(plain.withPmi).toBeCloseTo(plain.afterPmi, 6);
    expect(plain.afterPmi).toBeGreaterThan(6.3);
    expect(plain.afterPmi).toBeLessThan(6.5);
    const pmi = extraDownEarns(path(10, { pmiRateFor }), path(20, { pmiRateFor }));
    expect(pmi.hasPmi).toBe(true);
    expect(pmi.withPmi - pmi.afterPmi).toBeCloseTo(((765000 * 0.003) / 85000) * 100, 4);
  });
  it("gives up the tax savings on the extra interest", () => {
    const taxFor = ({ interest }) => interest * 0.3;
    const e = extraDownEarns(path(10, { taxFor }), path(20, { taxFor }));
    expect(e.afterPmi).toBeCloseTo(extraDownEarns(path(10), path(20)).afterPmi * 0.7, 4);
  });
});

describe("deductibleShare", () => {
  it("counts only the extra loan under the limit", () => {
    expect(deductibleShare(path(10), path(20))).toBeCloseTo(70000 / 85000, 6); // 765K vs 680K
    expect(deductibleShare(downPath({ price: 1000000, downPct: 10, rate: 6.5 }), downPath({ price: 1000000, downPct: 20, rate: 6.5 }))).toBe(0);
    expect(deductibleShare(downPath({ price: 500000, downPct: 10, rate: 6.5 }), downPath({ price: 500000, downPct: 20, rate: 6.5 }))).toBe(1);
  });
});

describe("downOptView", () => {
  const view = (downOpt, extra = {}) => downOptView({ price: PRICE, basePct: 20, rate: 6.5, termYears: 30, downOpt, pmiRateFor, income: 20000, baseDti: 0.40, maxDti: 0.45, confLimit: 700000, highBalLimit: 800000, ...extra });
  it("has nothing to say without a price", () => {
    expect(downOptView({ price: 0, basePct: 20, rate: 6.5, downOpt: null })).toBe(null);
  });
  it("gives the break-even with no market return picked, and no dollar gap", () => {
    const v = view({ on: true, alt: 10 });
    expect(v.ret).toBe(null);
    expect(v.rows).toBe(null);
    expect(v.be.kind).toBe("value");
    expect(v.options.find((o) => o.pct === 10).gap).toBe(null);
    expect(v.lo.downPct).toBe(10);
    expect(v.hi.downPct).toBe(20);
  });
  it("signs each row's gap from that row's side", () => {
    const v = view({ on: true, alt: 10, ret: 12 });
    expect(v.options.find((o) => o.pct === 10).gap).toBeGreaterThan(0);   // less down, hot market: ahead
    expect(v.options.find((o) => o.pct === 25).gap).toBeLessThan(0);      // more down, hot market: behind
    expect(v.at.gap).toBeCloseTo(v.options.find((o) => o.pct === 10).gap, 6);
  });
  it("flags a down payment that pushes DTI over the limit or changes the loan's category", () => {
    const v = view({ on: true });
    const five = v.options.find((o) => o.pct === 5);
    expect(five.dtiOver).toBe(true);
    expect(five.category).toBe("Jumbo");
    expect(five.categoryChanged).toBe(true);
    expect(v.options.find((o) => o.pct === 25).dtiOver).toBe(false);
  });
  it("uses a typed rate for that down payment only", () => {
    const v = view({ on: true, alt: 10, rates: { 10: 6.875 } });
    expect(v.lo.rate).toBe(6.875);
    expect(v.hi.rate).toBe(6.5);
    expect(v.be.ret).toBeGreaterThan(view({ on: true, alt: 10 }).be.ret);
  });
  it("adds the Blueprint's own down payment and compares one step down", () => {
    const v = view({ on: true }, { basePct: 12 });
    expect(v.options.map((o) => o.pct)).toEqual([5, 10, 12, 15, 20, 25]);
    expect(v.alt).toBe(10);
  });
});

describe("selling investments for the down payment", () => {
  const flat = (rate) => (gain) => ({ fed: gain * rate, niit: 0, state: 0, total: gain * rate });
  it("keeps what was typed, and a basis of 0 is a basis", () => {
    expect(normalizeDownOpt({ stock: { on: 1, value: "400000", basis: 0, term: "short" } }).stock).toEqual({ on: true, value: 400000, basis: 0, term: "short", pick: { on: false, value: null, basis: null } });
    expect(normalizeDownOpt({ stock: { on: true, value: 0, basis: "" } }).stock).toEqual({ on: true, value: null, basis: null, term: "long", pick: { on: false, value: null, basis: null } });
  });
  it("sells enough to net the down payment after the tax", () => {
    // Half of every dollar sold is gain, taxed at 20%: 10 cents a dollar.
    const s = stockSale({ need: 100000, value: 400000, basis: 200000, taxFor: flat(0.2) });
    expect(s.sell).toBeCloseTo(111111.11, 1);
    expect(s.gain).toBeCloseTo(55555.56, 1);
    expect(s.tax).toBeCloseTo(11111.11, 1);
    expect(s.net).toBeCloseTo(100000, 1);
    expect(s.rateOnGain).toBeCloseTo(0.2, 6);
    expect(s.covered).toBe(true);
    expect(s.cash).toBeCloseTo(0, 1);
  });
  it("has no tax with no gain, and none on a loss", () => {
    expect(stockSale({ need: 100000, value: 400000, basis: 400000, taxFor: flat(0.2) }).tax).toBe(0);
    const loss = stockSale({ need: 100000, value: 400000, basis: 500000, taxFor: flat(0.2) });
    expect(loss.tax).toBe(0); expect(loss.sell).toBeCloseTo(100000, 1);
  });
  it("sells everything and leaves the rest to cash when the holdings fall short", () => {
    const s = stockSale({ need: 100000, value: 50000, basis: 25000, taxFor: flat(0.2) });
    expect(s.sell).toBe(50000); expect(s.tax).toBeCloseTo(5000, 6);
    expect(s.covered).toBe(false); expect(s.cash).toBeCloseTo(55000, 6);
  });
  it("is nothing without holdings", () => {
    expect(stockSale({ need: 100000, value: 0, basis: 0 })).toBe(null);
  });
  it("the smaller down payment keeps the unsold shares at their old basis", () => {
    const tax = flat(0.2);
    const lo = stockSale({ need: 85000, value: 400000, basis: 200000, taxFor: tax });
    const hi = stockSale({ need: 170000, value: 400000, basis: 200000, taxFor: tax });
    const k = stockKept(lo, hi);
    expect(k.value).toBeCloseTo(85000 / 0.9, 1);
    expect(k.basis).toBeCloseTo(k.value / 2, 1);
    expect(k.taxNow).toBeCloseTo(85000 / 0.9 * 0.1, 1);
  });
  it("with no gain in the holdings the answer is the cash answer", () => {
    const args = { price: PRICE, basePct: 20, rate: 6.5, termYears: 30, pmiRateFor, gainTaxFor: (g) => g * 0.2, saleTaxFor: (g) => ({ total: g * 0.2 }) };
    const cash = downOptView({ ...args, downOpt: { on: true, ret: 8 } });
    const stock = downOptView({ ...args, downOpt: { on: true, ret: 8, stock: { on: true, value: 500000, basis: 500000 } } });
    expect(stock.be.ret).toBeCloseTo(cash.be.ret, 6);
    expect(stock.at.gap).toBeCloseTo(cash.at.gap, 2);
    expect(stock.stock.ready).toBe(true);
  });
  it("a gain in the holdings lowers the return it takes to keep them", () => {
    const args = { price: PRICE, basePct: 20, rate: 6.5, termYears: 30, pmiRateFor, gainTaxFor: (g) => g * 0.2, saleTaxFor: (g) => ({ total: g * 0.2 }) };
    const cash = downOptView({ ...args, downOpt: { on: true, ret: 8 } });
    const stock = downOptView({ ...args, downOpt: { on: true, ret: 8, stock: { on: true, value: 500000, basis: 100000 } } });
    expect(stock.be.ret).toBeLessThan(cash.be.ret);
    expect(stock.stock.kept.value).toBeGreaterThan(cash.hi.down - cash.lo.down);
    expect(stock.stock.kept.taxNow).toBeGreaterThan(0);
    expect(stock.options.find((o) => o.isBase).sale.tax).toBeGreaterThan(0);
  });
  it("waits for a cost basis, and for income", () => {
    const args = { price: PRICE, basePct: 20, rate: 6.5, termYears: 30, pmiRateFor };
    const noBasis = downOptView({ ...args, saleTaxFor: (g) => ({ total: g * 0.2 }), downOpt: { on: true, stock: { on: true, value: 500000 } } });
    expect(noBasis.stock.ready).toBe(false); expect(noBasis.stock.needs).toBe("basis");
    const noIncome = downOptView({ ...args, downOpt: { on: true, stock: { on: true, value: 500000, basis: 100000 } } });
    expect(noIncome.stock.needs).toBe("income"); expect(noIncome.options[0].sale).toBe(null);
  });
});

describe("load more down payments", () => {
  const args = { price: PRICE, basePct: 20, rate: 6.5, termYears: 30, pmiRateFor };
  it("adds 30, 40 and 50% to the sheet", () => {
    expect(downOptions(20, 0, true)).toEqual([5, 10, 15, 20, 25, 30, 40, 50]);
    const v = downOptView({ ...args, downOpt: { on: true, more: true } });
    expect(v.options.map((o) => o.pct)).toEqual([5, 10, 15, 20, 25, 30, 40, 50]);
    expect(v.more).toBe(true);
    expect(v.options.find((o) => o.pct === 50).be.kind).toBe("value");
  });
  it("keeps them off until asked, unless one is being compared", () => {
    expect(downOptView({ ...args, downOpt: { on: true } }).options.map((o) => o.pct)).toEqual([5, 10, 15, 20, 25]);
    const v = downOptView({ ...args, downOpt: { on: true, alt: 40 } });
    expect(v.alt).toBe(40); expect(v.more).toBe(true);
  });
});

describe("tax savings behind each down payment", () => {
  const taxFor = ({ interest }) => interest * 0.3;
  const taxDetailFor = ({ loan, interest }) => ({ loan, totalTaxSavings: interest * 0.3 });
  const args = { price: PRICE, basePct: 20, rate: 6.5, termYears: 30, pmiRateFor, taxFor, taxDetailFor };
  it("lists year one, the timeframe and what each gives up against the Blueprint's own", () => {
    const v = downOptView({ ...args, downOpt: { on: true, alt: 10, years: 7 } });
    const t10 = v.options.find((o) => o.pct === 10).tax, t20 = v.options.find((o) => o.pct === 20).tax;
    expect(t10.year1).toBeCloseTo(v.lo.taxYr[0], 6);
    expect(t10.total).toBeCloseTo(v.lo.taxYr.slice(0, 7).reduce((a, b) => a + b, 0), 6);
    expect(t10.detail.totalTaxSavings).toBeCloseTo(t10.year1, 6);
    expect(t20.lost1).toBe(0);
    expect(t10.lost1).toBeCloseTo(t20.year1 - t10.year1, 6);
    expect(t10.lost1).toBeLessThan(0);
    expect(t10.year1 - t20.year1).toBeCloseTo(v.earns.taxLost, 6);
  });
  it("is left out when there is no income to tax", () => {
    const v = downOptView({ ...args, taxFor: null, taxDetailFor: null, downOpt: { on: true, alt: 10 } });
    expect(v.options.every((o) => o.tax === null)).toBe(true);
  });
});

describe("picking which shares to sell (specific identification)", () => {
  const flat = (rate) => (gain) => ({ fed: gain * rate, niit: 0, state: 0, total: gain * rate });
  const hold = { value: 400000, basis: 200000, taxFor: flat(0.2) };
  it("sells the picked shares first, at their own basis", () => {
    const s = stockSale({ ...hold, need: 100000, first: { value: 200000, basis: 150000 } });
    expect(s.sell).toBeCloseTo(100000 / (1 - 0.25 * 0.2), 2);
    expect(s.gain).toBeCloseTo(s.sell * 0.25, 2);
    expect(s.net).toBeCloseTo(100000, 2);
    expect(s.tax).toBeLessThan(stockSale({ ...hold, need: 100000 }).tax);
  });
  it("goes on to the rest of the holding at the basis that is left", () => {
    const s = stockSale({ ...hold, need: 250000, first: { value: 200000, basis: 150000 } });
    expect(s.picked).toBe(200000);
    expect(s.gain).toBeCloseTo(200000 * 0.25 + (s.sell - 200000) * 0.75, 2);
    expect(s.net).toBeCloseTo(250000, 1);
  });
  it("is the average-cost sale when the picked shares carry the average basis", () => {
    const a = stockSale({ ...hold, need: 100000 }), b = stockSale({ ...hold, need: 100000, first: { value: 100000, basis: 50000 } });
    expect(b.sell).toBeCloseTo(a.sell, 4); expect(b.tax).toBeCloseTo(a.tax, 4);
  });
  it("leaves the smaller down payment the shares not sold, at their own basis", () => {
    const f = { value: 200000, basis: 150000 };
    const lo = stockSale({ ...hold, need: 150000, first: f }), hi = stockSale({ ...hold, need: 250000, first: f });
    const k = stockKept(lo, hi);
    expect(k.stock).toBeCloseTo(hi.sell - lo.sell, 4);
    expect(k.basis).toBeCloseTo(hi.basis - lo.basis, 4);
  });
  it("ignores picked shares that do not fit in the holding, and says so", () => {
    const args = { price: PRICE, basePct: 20, rate: 6.5, termYears: 30, pmiRateFor, gainTaxFor: (g) => g * 0.2, saleTaxFor: flat(0.2), cashToClose: PRICE * 0.2 + 20000 };
    const stock = { on: true, value: 400000, basis: 200000 };
    const bad = downOptView({ ...args, downOpt: { on: true, alt: 10, stock: { ...stock, pick: { on: true, value: 500000, basis: 100000 } } } });
    expect(bad.stock.pick.bad).toBe(true); expect(bad.stock.avgBase).toBe(null);
    const ok = downOptView({ ...args, downOpt: { on: true, alt: 10, stock: { ...stock, pick: { on: true, value: 200000, basis: 150000 } } } });
    expect(ok.stock.pick.used).toBe(true);
    expect(ok.stock.base.tax).toBeLessThan(ok.stock.avgBase.tax);
    expect(ok.stock.closing.costs).toBeCloseTo(20000, 2);
    expect(ok.stock.closing.sale.net).toBeCloseTo(PRICE * 0.2 + 20000, 0);
  });
});
