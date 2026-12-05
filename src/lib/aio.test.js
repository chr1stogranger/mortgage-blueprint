import { describe, it, expect } from "vitest";
import { AIO, isAio, AIO_RULES, normalizeAio, aioRate, aioRatePath, aioLimit, aioSimulate, aioCompLoan, aioCompare, aioSpan, aioMaxLtv, aioUpfrontMi } from "./aio.js";

const START = new Date(Date.UTC(2027, 0, 1));
const flat = (rate) => Array(360).fill(rate);

describe("All In One: rate", () => {
  it("is the index plus the margin", () => {
    const r = aioRate({ aio: { margin: 4 } });
    expect(r.index).toBe(AIO_RULES.index);
    expect(r.rate).toBeCloseTo(AIO_RULES.index + 4, 3);
    expect(r.cap).toBeCloseTo(r.rate + 6, 3);
    expect(r.floored).toBe(false);
  });
  it("never starts under the floor, and the floor is higher on an investment property", () => {
    expect(aioRate({ aio: { index: 0.5, margin: 2.5 } }).rate).toBe(3.75);
    expect(aioRate({ aio: { index: 0.5, margin: 2.5 } }).floored).toBe(true);
    expect(aioRate({ aio: { index: 0.5, margin: 2.5 }, investment: true }).rate).toBe(4.75);
  });
  it("a typed index replaces the published one", () => {
    const r = aioRate({ aio: { index: 3, margin: 3 } });
    expect(r.rate).toBe(6);
    expect(r.indexIsDefault).toBe(false);
  });
  it("limits by occupancy", () => {
    expect(aioMaxLtv(false)).toBe(80);
    expect(aioMaxLtv(true)).toBe(75);
  });
  it("a primary home goes to 90% with a 720 score; an investment property never does", () => {
    expect(aioMaxLtv(false, 719)).toBe(80);
    expect(aioMaxLtv(false, 720)).toBe(90);
    expect(aioMaxLtv(true, 800)).toBe(75);
    expect(AIO_RULES.minFico).toBe(700);
  });
  it("one-time mortgage insurance above 80%, on the whole line", () => {
    expect(aioUpfrontMi({ ltv: 80, fico: 780, line: 800000 })).toBeNull();
    expect(aioUpfrontMi({ ltv: 85, fico: 725, line: 850000 })).toEqual({ pct: 0.5, amount: 4250 });
    expect(aioUpfrontMi({ ltv: 85, fico: 745, line: 850000 }).pct).toBe(0.47);
    expect(aioUpfrontMi({ ltv: 90, fico: 760, line: 900000 })).toEqual({ pct: 0.56, amount: 5040 });
    expect(aioUpfrontMi({ ltv: 88, fico: 730, line: 880000 }).pct).toBe(0.86);
    // No price: a score under 720, or past 90%.
    expect(aioUpfrontMi({ ltv: 85, fico: 710, line: 850000 })).toBeNull();
    expect(aioUpfrontMi({ ltv: 92, fico: 800, line: 920000 })).toBeNull();
  });
});

describe("All In One: rate path", () => {
  it("stays put on a stable trend", () => {
    const p = aioRatePath({ aio: { index: 4, margin: 4 } });
    expect(p.rates).toHaveLength(360);
    expect(new Set(p.rates.map((r) => r.toFixed(4))).size).toBe(1);
    expect(p.rates[0]).toBe(8);
  });
  it("rises at the average yearly pace and stops at the target", () => {
    const p = aioRatePath({ aio: { index: 4, margin: 4, trend: "up1" } });
    expect(p.yearly[1]).toBeCloseTo(4.792, 3);
    expect(p.yearly[2]).toBe(5);
    expect(p.rates[359]).toBe(9);
    expect(p.rates[6]).toBeCloseTo(8 + 0.792 / 2, 3);
  });
  it("never passes the cap or drops under the floor", () => {
    const up = aioRatePath({ aio: { index: 4, margin: 4, trend: "max" } });
    expect(Math.max(...up.rates)).toBe(14);
    const down = aioRatePath({ aio: { index: 4, margin: 2.5, trend: "historical" } });
    expect(Math.min(...down.rates)).toBeCloseTo(AIO_RULES.indexHistorical + 2.5, 3);
    const floored = aioRatePath({ aio: { index: 2, margin: 2.5, trend: "historical" } });
    expect(Math.min(...floored.rates)).toBeCloseTo(AIO_RULES.indexHistorical + 2.5, 3);
    expect(Math.min(...aioRatePath({ aio: { index: 2, margin: 2.5, trend: "historical" }, investment: true }).rates)).toBe(4.75);
  });
});

describe("All In One: credit limit", () => {
  it("holds for 10 years, then steps down 1/240th a month to zero", () => {
    expect(aioLimit(480000, 0)).toBe(480000);
    expect(aioLimit(480000, 120)).toBe(480000);
    expect(aioLimit(480000, 121)).toBe(478000);
    expect(aioLimit(480000, 240)).toBe(240000);
    expect(aioLimit(480000, 360)).toBe(0);
  });
});

describe("All In One: simulation", () => {
  it("needs a balance and a rate path", () => {
    expect(aioSimulate({ balance: 0, rates: flat(8) })).toBeNull();
    expect(aioSimulate({ balance: 100000, rates: [8] })).toBeNull();
  });
  it("charges each day's balance: one untouched 31-day month", () => {
    // $400,000 at 7.3%: $80 a day.
    const sim = aioSimulate({ balance: 400000, limit: 500000, rates: flat(7.3), start: START });
    expect(sim.rows[0].interest).toBeCloseTo(80 * 31, 2);
    // Drafted from the line on the 21st of the next month.
    expect(sim.rows[1].balance).toBeCloseTo(400000 + 80 * 31, 2);
  });
  it("a deposit lowers the balance the day it arrives", () => {
    const sim = aioSimulate({ balance: 400000, limit: 500000, rates: flat(7.3), start: START, deposits: 36500, spending: 0 });
    // $36,500 off on day one: $7.30 a day less.
    expect(sim.rows[0].interest).toBeCloseTo((80 - 7.3) * 31, 2);
  });
  it("money left over each month pays it off, and more of it pays it off sooner", () => {
    const run = (deposits) => aioSimulate({ balance: 400000, rates: flat(8), start: START, deposits, spending: 8000 });
    const a = run(11000), b = run(12500);
    expect(a.payoffMonth).toBeGreaterThan(0);
    expect(b.payoffMonth).toBeLessThan(a.payoffMonth);
    expect(b.totalInterest).toBeLessThan(a.totalInterest);
    expect(a.forcedTotal).toBe(0);
    expect(a.rows).toHaveLength(a.payoffMonth);
  });
  it("savings parked in the line save about a year's interest on them", () => {
    const base = aioSimulate({ balance: 400000, limit: 400000, rates: flat(8), start: START, deposits: 10000, spending: 7300 });
    const parked = aioSimulate({ balance: 400000, limit: 400000, rates: flat(8), start: START, deposits: 10000, spending: 7300, savings: 50000 });
    expect(base.firstYearInterest - parked.firstYearInterest).toBeGreaterThan(50000 * 0.08 * 0.98);
    expect(parked.payoffMonth).toBeLessThan(base.payoffMonth);
  });
  it("paid more often, the same pay saves a little more", () => {
    const run = (depositFreq) => aioSimulate({ balance: 400000, rates: flat(8), start: START, deposits: 12000, spending: 9000, depositFreq });
    // A monthly check on the 1st is on the balance longest.
    expect(run("Monthly").totalInterest).toBeLessThan(run("Semi-Monthly").totalInterest);
    expect(Math.abs(run("Bi-Weekly").payoffMonth - run("Monthly").payoffMonth)).toBeLessThanOrEqual(6);
  });
  it("spending everything never pays it off: the limit does, from year 10", () => {
    const sim = aioSimulate({ balance: 400000, rates: flat(8), start: START, deposits: 9000, spending: 9000 });
    // The last few thousand go when one month's pay covers what the limit has left.
    expect(sim.endsAt).toBeGreaterThan(350);
    expect(sim.forcedTotal).toBeGreaterThan(390000);
    expect(sim.rows[sim.rows.length - 1].balance).toBe(0);
    expect(sim.rows[239].balance).toBeCloseTo(aioLimit(400000, 239), 0);
  });
  it("one-time money in and out lands in its month", () => {
    const sim = aioSimulate({ balance: 400000, limit: 500000, rates: flat(7.3), start: START, lumps: [{ amount: 100000, month: 3 }, { amount: -40000, month: 5 }] });
    expect(sim.rows[1].balance - sim.rows[2].balance).toBeGreaterThan(95000);
    expect(sim.rows[4].balance - sim.rows[3].balance).toBeGreaterThan(40000);
  });
});

describe("All In One: the traditional loan beside it", () => {
  it("amortizes: $400,000 at 6.5% for 30 years", () => {
    const c = aioCompLoan({ balance: 400000, rate: 6.5, termYears: 30 });
    expect(c.payment).toBe(2528.27);
    expect(c.payoffMonth).toBe(360);
    expect(c.totalInterest).toBeCloseTo(510177.95, -1);
  });
  it("extra principal shortens it", () => {
    const c = aioCompLoan({ balance: 400000, rate: 6.5, termYears: 30, extra: 500 });
    expect(c.payoffMonth).toBeLessThan(260);
    expect(c.outlay).toBe(3028.27);
  });
});

describe("All In One: the comparison", () => {
  it("does not simulate until deposits are typed in", () => {
    const c = aioCompare({ loan: 400000, aio: {}, marketRate: 6.5 });
    expect(c.ready).toBe(false);
    expect(c.sim).toBeNull();
    expect(c.monthlyInterest).toBeCloseTo(400000 * (AIO_RULES.index + 4) / 1200, 2);
    expect(c.comp.payment).toBe(2528.27);
  });
  it("a household with money left over: sooner, and less interest, at a higher rate", () => {
    const c = aioCompare({ loan: 400000, aio: { index: 3.93, margin: 4, deposits: 14000, spending: 9000, savings: 30000 }, marketRate: 6.5, start: START });
    expect(c.ready).toBe(true);
    expect(c.paysOff).toBe(true);
    expect(c.leftover).toBe(5000);
    expect(c.payoffMonth).toBeLessThan(120);
    expect(c.interestSaved).toBeGreaterThan(300000);
    expect(c.monthsSooner).toBe(360 - c.payoffMonth);
    expect(c.years).toHaveLength(31);
    expect(c.years[0]).toMatchObject({ aio: 370000, comp: 400000, limit: 400000 });
    expect(c.years[30].aio).toBe(0);
    // The same $5,000 a month on the traditional loan pays it off early too.
    expect(c.same.outlay).toBe(5000);
    expect(c.same.payoffMonth).toBeLessThan(130);
    expect(c.same.payoffMonth).toBeGreaterThan(c.payoffMonth - 24);
  });
  it("a household that spends what it earns is told so", () => {
    const c = aioCompare({ loan: 400000, aio: { deposits: 9000, spending: 9000 }, marketRate: 6.5, start: START });
    expect(c.paysOff).toBe(false);
    expect(c.interestSaved).toBeLessThan(0);
    expect(c.sim.forcedMonth).toBe(1);
  });
});

describe("All In One: bits", () => {
  it("names", () => { expect(isAio(AIO)).toBe(true); expect(isAio("HELOC")).toBe(false); });
  it("cleans what a scenario stored", () => {
    const a = normalizeAio({ margin: "3.25", deposits: "12000", spending: -5, lumpInMonth: 400, trend: "nope", compTerm: 17 });
    expect(a).toMatchObject({ margin: 3.25, deposits: 12000, spending: null, lumpInMonth: null, trend: "stable", compTerm: 30, index: null });
    expect(normalizeAio(null).margin).toBe(4);
  });
  it("spans", () => { expect(aioSpan(100)).toBe("8 yr 4 mo"); expect(aioSpan(24)).toBe("2 yr"); expect(aioSpan(7)).toBe("7 mo"); });
});
