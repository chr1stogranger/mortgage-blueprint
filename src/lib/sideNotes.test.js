import { ariveLockDates } from "./sideNotes.js";
import { describe, it, expect } from "vitest";
import { taxPaidText, SIDE_NOTES_DEFAULTS, SIDE_CARD_IDS, cardLayout, moveCard, normalizeSideNotes, parseYmd, toYmd, addDays, daysBetween, escrowSchedule, supplementalEstimate, keyDates, inDays, pmiByDown, pmiDropOff } from "./sideNotes.js";

const cents = (n) => Math.round(n * 100) / 100;

describe("normalizeSideNotes", () => {
  it("fills defaults for a scenario saved before Side Notes", () => {
    expect(normalizeSideNotes(undefined)).toEqual({ ...SIDE_NOTES_DEFAULTS });
    expect(normalizeSideNotes(null)).toEqual({ ...SIDE_NOTES_DEFAULTS });
  });
  it("keeps good values and drops bad ones", () => {
    const n = normalizeSideNotes({ sellerTaxes: "5000", ratified: "2026-12-01", apprDays: 12, loanDays: -3, lockDate: "2026-02-31", lockDays: 45 });
    expect(n).toEqual({ sellerTaxes: 5000, ratified: "2026-12-01", apprDays: 12, loanDays: 17, lockDate: "", lockDays: 45, lockOwn: false, sheet: {}, insCoverage: null, taxPaid: { first: null, second: null } });
  });
  it("keeps a typed dwelling coverage, drops a blank or negative one", () => {
    expect(normalizeSideNotes({ insCoverage: "1310000" }).insCoverage).toBe(1310000);
    expect(normalizeSideNotes({ insCoverage: "" }).insCoverage).toBe(null);
    expect(normalizeSideNotes({ insCoverage: -5 }).insCoverage).toBe(null);
  });
  it("treats an empty seller bill as not entered, and zero as zero", () => {
    expect(normalizeSideNotes({ sellerTaxes: "" }).sellerTaxes).toBe(null);
    expect(normalizeSideNotes({ sellerTaxes: 0 }).sellerTaxes).toBe(0);
  });
});

describe("dates", () => {
  it("parses and prints local days", () => {
    const d = parseYmd("2026-12-01");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 1]);
    expect(toYmd(d)).toBe("2026-12-01");
    expect(parseYmd("2026-13-01")).toBe(null);
    expect(parseYmd("")).toBe(null);
  });
  it("counts days across a year end", () => {
    expect(toYmd(addDays(parseYmd("2026-12-01"), 45))).toBe("2027-01-15");
    expect(daysBetween(parseYmd("2026-12-01"), parseYmd("2027-01-15"))).toBe(45);
    expect(daysBetween(parseYmd("2027-01-15"), parseYmd("2026-12-01"))).toBe(-45);
  });
});

describe("escrowSchedule", () => {
  // Chris's template: $1,642.13 taxes + $200 insurance a month, reserves of
  // 6 months of taxes and 3 of insurance, closing in January.
  const base = { closingMonth: 1, monthlyTax: 19705.61 / 12, monthlyIns: 200, startingBalance: 10452.81 };

  it("starts with the first payment, two months after closing", () => {
    const s = escrowSchedule(base);
    expect(s.rows).toHaveLength(12);
    expect(s.firstMonthIdx).toBe(2);                    // March
    expect(s.rows[0].monthIdx).toBe(2);
    expect(s.rows[11].monthIdx).toBe(1);                // February
    expect(cents(s.monthlyDeposit)).toBe(1842.13);
  });
  it("matches the template's running balance", () => {
    const s = escrowSchedule(base);
    expect(cents(s.rows[0].balance)).toBe(12294.94);    // March
    expect(cents(s.rows[1].disbursement)).toBe(9852.81); // April installment
    expect(cents(s.rows[1].balance)).toBe(4284.27);
    expect(cents(s.rows[8].balance)).toBe(17179.21);    // November
    expect(s.lowIdx).toBe(1);
    expect(cents(s.peak)).toBe(17179.21);
  });
  it("pays the insurance out on the closing-month anniversary", () => {
    const s = escrowSchedule(base);
    const jan = s.rows.find((r) => r.monthIdx === 0);
    expect(cents(jan.disbursement)).toBe(2400);
    const dec = s.rows.find((r) => r.monthIdx === 11);
    expect(cents(dec.disbursement)).toBe(9852.81);
  });
  it("uses the policy's own renewal month when given one", () => {
    const s = escrowSchedule({ ...base, insMonth: 7 });
    expect(cents(s.rows.find((r) => r.monthIdx === 6).disbursement)).toBe(2400);
    expect(s.rows.find((r) => r.monthIdx === 0).disbursement).toBe(0);
  });
  it("leaves out whatever isn't escrowed", () => {
    const s = escrowSchedule({ ...base, monthlyIns: 0, startingBalance: 9852.81 });
    expect(cents(s.monthlyDeposit)).toBe(1642.13);
    expect(s.rows.every((r) => r.monthIdx === 3 || r.monthIdx === 11 || r.disbursement === 0)).toBe(true);
  });
  it("wraps the year for a December closing", () => {
    const s = escrowSchedule({ ...base, closingMonth: 12 });
    expect(s.firstMonthIdx).toBe(1);                    // February
  });
});

describe("supplementalEstimate", () => {
  it("is null until the seller's bill is entered", () => {
    expect(supplementalEstimate({ yearlyTax: 19705.61, sellerTaxes: null })).toBe(null);
  });
  it("is the gap between the two yearly bills, in two halves", () => {
    const s = supplementalEstimate({ yearlyTax: 19705.61, sellerTaxes: 5000 });
    expect(cents(s.total)).toBe(14705.61);
    expect(cents(s.each)).toBe(7352.81);
  });
  it("never goes negative", () => {
    expect(supplementalEstimate({ yearlyTax: 4000, sellerTaxes: 5000 }).total).toBe(0);
  });
});

describe("pmiByDown", () => {
  const rateFor = (ltv) => (ltv > 0.95 ? 0.0058 : ltv > 0.90 ? 0.0038 : ltv > 0.85 ? 0.0030 : 0.0019);
  it("prices each down payment off its own loan", () => {
    const rows = pmiByDown({ price: 1000000, rateFor });
    expect(rows.map((r) => r.downPct)).toEqual([3, 5, 10, 15, 20]);
    expect(rows.map((r) => r.ltv)).toEqual([0.97, 0.95, 0.9, 0.85, 0.8]);
    expect(cents(rows[1].monthly)).toBe(cents((950000 * 0.0038) / 12));   // 5% down → 95% bucket
    expect(cents(rows[2].monthly)).toBe(cents((900000 * 0.0030) / 12));
  });
  it("has no PMI at 20% down, whatever the card says", () => {
    const rows = pmiByDown({ price: 1000000, rateFor: () => 0.01 });
    expect(rows[4]).toMatchObject({ downPct: 20, rate: 0, monthly: 0 });
  });
});

describe("pmiDropOff", () => {
  // $950,000 at 7% for 30 years on a $1,000,000 home.
  const base = { loan: 950000, annualRate: 7, termYears: 30, value: 1000000, firstPayment: parseYmd("2027-03-01") };
  it("finds the payments that reach 80% and 78%", () => {
    const d = pmiDropOff(base);
    // Check against the closed-form balance instead of trusting the loop.
    const mr = 0.07 / 12, n = 360;
    const pmt = (950000 * mr) / (1 - Math.pow(1 + mr, -n));
    const bal = (k) => 950000 * Math.pow(1 + mr, k) - pmt * ((Math.pow(1 + mr, k) - 1) / mr);
    expect(bal(d.at80.n)).toBeLessThanOrEqual(800000.01);
    expect(bal(d.at80.n - 1)).toBeGreaterThan(800000);
    expect(bal(d.at78.n)).toBeLessThanOrEqual(780000.01);
    expect(bal(d.at78.n - 1)).toBeGreaterThan(780000);
    expect(d.at78.n).toBeGreaterThan(d.at80.n);
  });
  it("dates each one from the first payment", () => {
    const d = pmiDropOff(base);
    const first = parseYmd("2027-03-01");
    expect(toYmd(d.at80.date)).toBe(toYmd(new Date(first.getFullYear(), first.getMonth() + d.at80.n - 1, 1)));
    expect(pmiDropOff({ ...base, firstPayment: null }).at80.date).toBe(null);
  });
  it("is null for a loan already there, and for inputs that make no schedule", () => {
    const d = pmiDropOff({ ...base, loan: 790000 });
    expect(d.at80).toBe(null);
    expect(d.at78.n).toBeGreaterThan(0);
    expect(pmiDropOff({ ...base, value: 0 })).toBe(null);
    expect(pmiDropOff({ ...base, termYears: 0 })).toBe(null);
  });
  it("handles a 0% rate", () => {
    const d = pmiDropOff({ loan: 900000, annualRate: 0, termYears: 30, value: 1000000 });
    expect(d.at80.n).toBe(40);   // $2,500 a month off $900,000 → $800,000 after 40
  });
});

describe("keyDates", () => {
  const notes = { ratified: "2026-12-01", apprDays: 12, loanDays: 17, lockDate: "2026-12-02", lockDays: 45 };
  const closing = parseYmd("2027-01-15");
  const today = parseYmd("2026-12-01");

  it("lays out a purchase", () => {
    const k = keyDates({ closing, notes, california: true, today });
    expect(k.contract.map((r) => [r.id, r.date && toYmd(r.date)])).toEqual([
      ["ratified", "2026-12-01"], ["appr", "2026-12-13"], ["loan", "2026-12-18"], ["coe", "2027-01-15"],
    ]);
    expect(k.contract[3].days).toBe(45);
    expect(toYmd(k.lock[1].date)).toBe("2027-01-16");
    expect(k.lockShort).toBe(0);
    expect(k.after.map((r) => [r.id, toYmd(r.date)])).toEqual([
      ["ins", "2027-01-15"], ["first", "2027-03-01"], ["tax1", "2027-04-10"], ["tax2", "2027-12-10"],
    ]);
    expect(k.next).toMatchObject({ id: "appr", days: 12 });
  });
  it("flags a lock that runs out before closing", () => {
    const k = keyDates({ closing, notes: { ...notes, lockDays: 30 }, today });
    expect(toYmd(k.lock[1].date)).toBe("2027-01-01");
    expect(k.lockShort).toBe(14);
  });
  it("has no contract, insurance or tax rows it can't stand behind", () => {
    const k = keyDates({ closing, notes: {}, isRefi: true, california: false, today });
    expect(k.contract).toEqual([{ id: "coe", label: "Closing", date: closing }]);
    expect(k.lock.map((r) => r.date)).toEqual([null, null]);
    expect(k.after.map((r) => r.id)).toEqual(["first"]);
    expect(k.next).toMatchObject({ id: "coe", days: 45 });
  });
  it("leaves contingency dates blank until the contract is ratified", () => {
    const k = keyDates({ closing, notes: {}, today });
    expect(k.contract.slice(0, 3).map((r) => r.date)).toEqual([null, null, null]);
    expect(k.contract[3].days).toBe(null);
  });
  it("words the countdown", () => {
    expect([inDays(0), inDays(1), inDays(12)]).toEqual(["today", "tomorrow", "in 12 days"]);
  });
});

describe("cardLayout", () => {
  it("starts with Loan notes on top and nothing folded", () => {
    expect(cardLayout(null)).toEqual({ order: [...SIDE_CARD_IDS], closed: [] });
    expect(cardLayout(null).order[0]).toBe("notes");
  });
  it("keeps a saved order, dropping what it doesn't know and repeats", () => {
    const l = cardLayout({ order: ["dates", "bogus", "notes", "dates", ...SIDE_CARD_IDS.filter((x) => x !== "dates" && x !== "notes")], closed: ["tax", "nope", "tax"] });
    expect(l.order.slice(0, 2)).toEqual(["dates", "notes"]);
    expect(l.order).toHaveLength(SIDE_CARD_IDS.length);
    expect(l.closed).toEqual(["tax"]);
  });
  it("slots in a card the saved order has never seen", () => {
    const l = cardLayout({ order: ["dates", "tax", "notes"] });
    expect([...l.order].sort()).toEqual([...SIDE_CARD_IDS].sort());
    expect(l.order.slice(0, 2)).toEqual(["dates", "assets"]);
    // Home insurance (added 2026-12-03) slots in right after tax, then escrow.
    expect(l.order.indexOf("ins")).toBe(l.order.indexOf("tax") + 1);
    expect(l.order.indexOf("escrow")).toBe(l.order.indexOf("tax") + 2);
    expect(l.order.indexOf("calc")).toBeGreaterThan(l.order.indexOf("seller"));
  });
});

describe("moveCard", () => {
  const order = ["notes", "tax", "seller", "dates"];
  it("moves one place up or down", () => {
    expect(moveCard(order, "dates", -1)).toEqual(["notes", "tax", "dates", "seller"]);
    expect(moveCard(order, "notes", 1)).toEqual(["tax", "notes", "seller", "dates"]);
  });
  it("stays put at either end", () => {
    expect(moveCard(order, "notes", -1)).toBe(order);
    expect(moveCard(order, "dates", 1)).toBe(order);
  });
  it("steps over a card that isn't on screen", () => {
    const shown = ["notes", "tax", "dates"];
    expect(moveCard(order, "dates", -1, shown)).toEqual(["notes", "dates", "tax", "seller"]);
    expect(moveCard(order, "tax", 1, shown)).toEqual(["notes", "seller", "dates", "tax"]);
  });
});

describe("normalizeSideNotes sheet", () => {
  it("keeps the calculator's cells and drops junk", () => {
    expect(normalizeSideNotes({ sheet: { A1: "5", Z9: "x", B2: "=A1*2" } }).sheet).toEqual({ A1: "5", B2: "=A1*2" });
    expect(normalizeSideNotes({ sheet: "nope" }).sheet).toEqual({});
  });
});

describe("ariveLockDates", () => {
  const at = (key_dates, purpose = "purchase") => ({ purpose, key_dates });
  it("turns Arive's two days into a date and a number of days", () => {
    expect(ariveLockDates(at({ lock_date: "2026-12-15", lock_expiration: "2027-01-08" }), false)).toEqual({ lockDate: "2026-12-15", lockDays: 24 });
  });
  it("is nothing without both days, or for the other kind of loan", () => {
    expect(ariveLockDates(null, false)).toBe(null);
    expect(ariveLockDates(at({ lock_date: null, lock_expiration: "2027-01-08" }), false)).toBe(null);
    expect(ariveLockDates(at({ lock_date: "2026-12-15", lock_expiration: "2026-12-15" }), false)).toBe(null);
    expect(ariveLockDates(at({ lock_date: "2026-12-15", lock_expiration: "2027-01-08" }), true)).toBe(null);
  });
});

describe("tax bill paid marks", () => {
  it("keeps paid / unpaid per installment and drops anything else", () => {
    expect(normalizeSideNotes({}).taxPaid).toEqual({ first: null, second: null });
    expect(normalizeSideNotes({ taxPaid: { first: "paid", second: "yes" } }).taxPaid).toEqual({ first: "paid", second: null });
  });
  it("says them in one line", () => {
    expect(taxPaidText({ first: "paid", second: "unpaid" })).toBe("1st installment paid · 2nd installment not paid");
    expect(taxPaidText({ first: null, second: null })).toBe("");
  });
});
