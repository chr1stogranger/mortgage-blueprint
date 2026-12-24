// The settlement-compare script's pure half and its engine. Every name,
// address and figure here is made up: never a real client's statement.
import { describe, it, expect, beforeAll } from "vitest";
import {
  truthToReading, savedToReading, componentOf, landings, statementLedger, blueprintLedger, reconcile, readerCheck, syntheticState, nudged,
} from "./compare.mjs";
import { loadEngine } from "./engine.mjs";
import { statementFromReading, buildPlan, planPatch, settledCheck, settledTerms, normalizeSettled, PATCH_KEYS, CURRENT_KEYS } from "../../src/lib/settlement.js";

const L = (section, description, debit, credit = null) => ({ section, description, debit, credit });
const TRUTH = {
  transaction: "purchase", property_address: "4 Made Up Way, Anytown, CA 90000", settlement_date: "2026-06-10",
  sale_price: 500000, loan_amount: 400000,
  lines: [
    L("Financial", "Sale Price", 500000), L("Financial", "Loan Amount", null, 400000), L("Financial", "Earnest Money Deposit", null, 10000),
    L("Loan Charges", "Underwriting Fee", 1000), L("Loan Charges", "Prepaid Interest $73.97/day", 1553.37),
    L("Loan Charges", "Homeowner's Insurance 3 mo @$100.00/mo", 300),
    L("Title Charges", "Title - Escrow Fee", 1500), L("Miscellaneous", "Homeowner's Insurance Premium", 1200),
  ],
  subtotal_debit: 505553.37, subtotal_credit: 410000, due_from_borrower: 95553.37, due_to_borrower: null,
};

describe("componentOf", () => {
  const c = (s, d, debit, credit) => componentOf(L(s, d, debit, credit));
  it("tells reserves, a premium, a tax bill and a proration apart", () => {
    expect(c("New Loan Charges", "Homeowners Insurance 3.000 Months at $90.00 per Month", 270)).toBe("impounds");
    expect(c("New Loan Charges", "Property Taxes", 900)).toBe("impounds");
    expect(c("New Loan Charges", "Aggregate Adjustment", null, 50)).toBe("impounds");
    expect(c("Miscellaneous Charges", "Homeowner's Insurance Premium", 1200)).toBe("premium");
    expect(c("Miscellaneous Charges", "Homeowner's Insurance Premium 12 months", 1200)).toBe("premium");
    expect(c("Title Charges", "Lender's Title Insurance $900.00 Undiscounted Rate", 400)).toBe("fees");
    expect(c("Miscellaneous Charges", "Property Taxes 1st Install", 4000)).toBe("taxInstallment");
    expect(c("Prorations/Adjustments", "County Taxes 06/10/26 to 07/01/26", 80)).toBe("proration");
    expect(c("New Loan Charges", "Tax Service Fee", 85)).toBe("fees");
  });
  it("tells money in from credits", () => {
    expect(c("Financial Consideration", "Buyers Funds to Close", null, 9000)).toBe("deposits");
    expect(c("Financial Consideration", "Seller Credit to Buyer", null, 9000)).toBe("credits");
    expect(c("New Loan Charges", "Lender Credits", null, 90)).toBe("credits");
    expect(c("Financial Consideration", "Loan Amount", null, 90000)).toBe("loan");
    expect(c("Commissions", "Commission - Selling Agent", 900)).toBe("commission");
    expect(c("Payoffs", "Payoff of First Mortgage Loan", 90000)).toBe("payoff");
    expect(c("New Loan Charges", "VA Funding Fee", 9000)).toBe("fundingFee");
  });
});

describe("readings", () => {
  it("takes a truth file, a raw reading and the route's answer", () => {
    const r = truthToReading(TRUTH);
    expect(r.due_from_buyer).toBe(95553.37);
    const s = statementFromReading(r).statement;
    const back = savedToReading({ ok: true, statement: s });
    expect(readerCheck(r, back).ok).toBe(true);
    expect(savedToReading({ ok: false })).toBe(null);
  });
  it("names what the reader got wrong", () => {
    const r = truthToReading(TRUTH);
    const bad = { ...r, lines: r.lines.filter((l) => !/Premium/.test(l.description)).map((l) => {
      if (/Underwriting/.test(l.description)) return { ...l, debit: 1006 };
      if (/Escrow Fee/.test(l.description)) return { ...l, debit: null, credit: 1500 };
      return l;
    }).concat(L("Loan Charges", "Doc Prep", 77)) };
    const c = readerCheck(r, bad);
    expect(c.missing.map((l) => l.description)).toEqual(["Homeowner's Insurance Premium"]);
    expect(c.extra.map((l) => l.description)).toEqual(["Doc Prep"]);
    expect(c.amount).toHaveLength(1);
    expect(c.column).toHaveLength(1);
    expect(c.matched).toBe(5);
  });
});

describe("syntheticState", () => {
  it("works the rate back from the per-day interest, on either year", () => {
    const at = (perDay) => syntheticState({ ...truthToReading(TRUTH), loan_amount: 365000, lines: [L("Loan Charges", `Prepaid Interest $${perDay} per day`, 100)] }, {}, { isRefi: false }).state;
    expect(at("70.00").rate).toBe(7);
    expect(at("70.97").rate).toBe(7); // 360-day year
    expect(at("70.00")).toMatchObject({ city: "Anytown", propertyZip: "90000", closingDay: 10 });
  });
});

// A made-up purchase with every kind of line that ever went astray: a financed
// VA fee, a car paid off, funds by wire, commission paid by the buyer against a
// seller credit, a tax bill, a 360-day year from the day before, impounds under
// loan charges with an adjustment, the buyer's own share of transfer tax, and a
// credit nobody has a name for.
const BUSY = {
  transaction: "purchase", property_address: "7 Invented Ct, Anytown, CA 90000", settlement_date: "2026-08-20", sale_price: 480000, loan_amount: 429660,
  lines: [
    L("Financial Consideration", "Sale Price of Property", 480000), L("Financial Consideration", "Loan Amount", null, 429660),
    L("Financial Consideration", "Deposit", null, 9000), L("Financial Consideration", "Buyers Funds to Close", null, 80123.45), L("Financial Consideration", "Seller Credit", null, 12000),
    L("Financial Consideration", "Good Neighbor Thank You", null, 75.5),
    L("Prorations/Adjustments", "County Taxes 07/01/26 to 08/20/26", null, 611.11),
    L("New Loan Charges", "VA Funding Fee", 9660), L("New Loan Charges", "Underwriting Fee", 995), L("New Loan Charges", "1% of Loan Amount (Points)", 4296.61),
    L("New Loan Charges", "Prepaid Interest $74.60 per day 08/19/26 to 09/01/26", 969.8),
    L("New Loan Charges", "Homeowners Insurance 3.000 Months at $101.17 per Month", 303.51), L("New Loan Charges", "Property Taxes 6.000 Months at $480.02 per Month", 2880.12), L("New Loan Charges", "Aggregate Adjustment", null, 202.35),
    L("Title & Escrow Charges", "Title - Escrow Fee", 1444), L("Title & Escrow Charges", "Title - Lender's Title Insurance; $900.00 Undiscounted Rate", 612),
    L("Government Charges", "Recording Fees", 131), L("Government Charges", "County Transfer Tax", 264), L("Government Charges", "City Transfer Tax", 1000),
    L("Commissions", "Commission - Selling Agent", 12000),
    L("Miscellaneous Charges", "Homeowner's Insurance Premium", 1214.07), L("Miscellaneous Charges", "Property Taxes 1st Install 2026-2027 to Sample County", 2880.13),
    L("Payoffs", "Payoff - Sample Auto Finance", 11222.33),
  ],
};
// A made-up refinance: two old loans, one with its interest and a fee.
const REFI = {
  transaction: "refinance", property_address: "3 Pretend Rd, Anytown, CA 90000", settlement_date: "2026-09-14", sale_price: null, loan_amount: 510000,
  lines: [
    L("Financial", "Loan Amount", null, 510000), L("Financial", "Lender Credit", null, 850),
    L("Payoffs", "Payoff of First Mortgage", 402111.11), L("Payoffs", "Interest to 09/18/26", 1050.22), L("Payoffs", "Reconveyance Fee", 45), L("Payoffs", "Second Mortgage - Sample Credit Union", 38500),
    L("Loan Charges", "Underwriting Fee", 1100), L("Loan Charges", "Appraisal Fee", 425), L("Loan Charges", "Prepaid Interest $86.63 per day", 1472.71),
    L("Impounds", "Property Taxes 4 mo @ $700.00/mo", 2800), L("Impounds", "Aggregate Adjustment", null, 100.01),
    L("Title Charges", "Title - Escrow Fee", 675), L("Title Charges", "Title - Lender's Title Insurance", 780), L("Government", "Recording Fees", 142),
  ],
};
// Made-up Closing Disclosures of a refinance. One brings cash in: escrow waived,
// a tax bill in section F, and interest whose printed total is not rate x days.
const CD_IN = {
  kind: "closing_disclosure", transaction: "refinance", property_address: "15 Pretend Path, Anytown, CA 90000", settlement_date: "2026-03-09", disbursement_date: "2026-03-13", sale_price: null, loan_amount: 300000,
  lines: [
    L("Loan", "Loan Amount", null, 300000),
    L("A. Origination Charges", "Underwriting Fee", 1010), L("B. Services Borrower Did Not Shop For", "Credit Report", 88), L("B. Services Borrower Did Not Shop For", "Title - Sample Review", 777),
    L("B. Services Borrower Did Not Shop For", "Appraisal Fee (paid by others)", null), L("C. Services Borrower Did Shop For", "Notary (POC $125.00 by lender)", 0),
    L("E. Taxes and Other Government Fees", "Recording Fees (Deed: $11.00, Mortgage: $101.00)", 101),
    L("F. Prepaids", "Prepaid Interest ($52.40 per day from 3/13/26 to 4/1/26)", 995.67), L("F. Prepaids", "Property Taxes (6 mo.) to Sample County Tax Collector 1st Installment", 3131.31),
    L("Payoffs and Payments", "Payoff to Sample Servicing for Mortgage Loan", 512345.67),
  ],
};
// One gives cash back: a second lien and a card paid off, impounds with an
// adjustment, an insurance premium, a lender credit and a cure.
const CD_OUT = {
  kind: "closing_disclosure", transaction: "refinance", purpose: "Cash-Out", property_address: "21 Imaginary Ave, Anytown, CA 90000", settlement_date: "2026-05-04", disbursement_date: "2026-05-08", sale_price: null, loan_amount: 610000,
  lines: [
    L("Loan", "Loan Amount", null, 610000),
    L("A. Origination Charges", "1% of Loan Amount (Points)", 6100), L("A. Origination Charges", "Underwriting Fee", 1111), L("C. Services Borrower Did Shop For", "Title - Lender's Title Insurance", 640),
    L("E. Taxes and Other Government Fees", "Recording Fees", 133), L("F. Prepaids", "Homeowner's Insurance Premium (12 mo.) to Sample Insurance", 1717.17), L("F. Prepaids", "Prepaid Interest ($106.55 per day from 5/8/26 to 6/1/26)", 2557.2),
    L("G. Initial Escrow Payment at Closing", "Homeowner's Insurance $143.10 per month for 3 mo.", 429.3), L("G. Initial Escrow Payment at Closing", "Property Taxes $505.05 per month for 4 mo.", 2020.2), L("G. Initial Escrow Payment at Closing", "Aggregate Adjustment", null, 143.13),
    L("J. Total Closing Costs", "Lender Credits", null, 777.77), L("Payoffs and Payments", "Tolerance cure from lender", null, 33.33),
    L("Payoffs and Payments", "Payoff to Sample Servicing, first mortgage", 402020.02), L("Payoffs and Payments", "Payoff to Sample Credit Union, home equity line of credit", 55555.55), L("Payoffs and Payments", "Sample Card Services credit card", 9999.99),
  ],
};
const cents = (v) => Math.round(v * 100) / 100;
const finish = (t) => {
  const debit = cents(t.lines.reduce((x, l) => x + (l.debit || 0), 0)); const credit = cents(t.lines.reduce((x, l) => x + (l.credit || 0), 0));
  const due = cents(debit - credit);
  return { final: true, ...t, subtotal_debit: debit, subtotal_credit: credit, due_from_borrower: due > 0 ? due : null, due_to_borrower: due < 0 ? -due : null };
};

describe("through the app's own math", () => {
  let createEngine; let info;
  beforeAll(async () => { info = await loadEngine(); createEngine = info.createEngine; }, 120000);

  const run = (truth, extra = {}, { off = false, estimated, lock } = {}) => {
    const isRefi = truth.transaction === "refinance";
    const reading = { ...truthToReading(finish(truth)), ...(estimated === undefined ? {} : { estimated }) };
    const { statement } = statementFromReading(reading, "", { isRefi });
    const e = createEngine();
    const start = { ...syntheticState(reading, truth, { isRefi }).state, ...extra };
    e.load(off ? nudged(start, { isRefi }) : start);
    const before = e.read();
    const saved = e.save();
    const plan = buildPlan(statement, { isRefi, hoa: before.state.hoa, loanType: before.state.loanType, lock });
    const patch = planPatch(plan, statement, Object.fromEntries(CURRENT_KEYS.map((k) => [k, before.state[k]])), { exemption: before.calc.exemption || 0 });
    e.patch(patch);
    const look = () => {
      const { calc, state } = e.read();
      const bp = blueprintLedger(calc, plan, { isRefi, salesPrice: state.salesPrice });
      const lines = landings(statement, { labels: {}, sections: {}, hoa: state.hoa, plan });
      return { calc, state, bp, lines, ledger: reconcile(statementLedger(reading), bp, lines), own: plan.settled && settledCheck(plan.settled, calc, { isRefi, salesPrice: state.salesPrice }) };
    };
    return { e, plan, patch, saved, statement, look, ...look() };
  };
  const matches = (r) => {
    expect(r.ledger.rows.filter((x) => x.diff)).toEqual([]);
    expect(r.lines.filter((l) => l.status === "dropped")).toEqual([]);
    expect(r.own).toMatchObject({ match: true, diff: 0, off: [] });
    expect(r.ledger.match).toBe(true);
    expect(r.bp.rest).toBe(0);
  };

  it("the closing math lists everything it reads, so no figure goes stale", () => {
    expect(info.staleInputs).toEqual([]);
  });
  it("a plain purchase comes to the statement's balance", () => {
    const r = run(TRUTH); matches(r);
    expect(r.calc.fundsIn).toBe(10000);
    expect(r.calc.balanceDue).toBe(95553.37);
  });
  it.each([["from the same terms", {}], ["from another price, loan, date and credits", { off: true }]])("a purchase with every odd line matches %s, and still does once reopened", (_, how) => {
    const r = run(BUSY, { loanType: "VA", vaUsage: "First Use" }, how);
    matches(r);
    expect(r.calc.loan).toBe(429660);
    expect(r.calc.vaFundingFee).toBe(9660);
    expect(r.calc.buyerCommAmt).toBe(12000);
    expect(r.calc.payoffAtClosing).toBe(11222.33);
    expect(r.state).toMatchObject({ salesPrice: 480000, closingYear: 2026, closingMonth: 8, closingDay: 20, sellerCredit: 12000, realtorCredit: 0 });
    r.e.reopen();
    matches(r.look());
  });
  it.each([[{}], [{ off: true }]])("a refinance with two old loans matches, and still does once reopened %o", (how) => {
    const r = run(REFI, {}, how); matches(r);
    expect(r.calc.refiNetPayoff).toBe(cents(402111.11 + 1050.22 + 45 + 38500));
    r.e.reopen(); matches(r.look());
    expect(r.look().state).toMatchObject({ appraisalFee: 425, escrowFee: 675, closingMonth: 9, closingDay: 14 });
  });
  // Every screen reads one of these for the cash at closing.
  const sameEverywhere = (r, due) => {
    expect(r.calc.settledOn).toBe(true);
    [r.calc.balanceDue, r.calc.cashToClose, -r.calc.refiEstCashOut].forEach((v) => expect(cents(v)).toBe(due));
    expect(cents(r.calc.refiPayoffAmount + r.calc.refiSecondPayoffAmt + r.calc.refiThirdPayoffAmt + r.calc.refiDebtPayoffTotal)).toBe(r.calc.refiNetPayoff);
    expect(cents(r.calc.refiPayoffBalance + r.calc.refiPayoffInterest + (r.state.refiPayoffFees || 0))).toBe(r.calc.refiPayoffAmount);
    expect(cents(r.calc.refiNetNewLoan - r.calc.refiNetClosingCosts - r.calc.refiNetPrepaids - r.calc.refiNetPayoff + r.calc.refiNetCredits)).toBe(-due);
  };
  it.each([[{}], [{ off: true }]])("a Closing Disclosure that brings cash in locks by itself and matches %o", (how) => {
    const due = cents(1010 + 88 + 777 + 101 + 995.67 + 3131.31 + 512345.67 - 300000);
    const r = run(CD_IN, {}, how); matches(r); sameEverywhere(r, due);
    expect(r.calc.prepaidInt).toBe(995.67); // printed, not 19 x 52.40
    expect(r.calc.taxAtClosing).toBe(3131.31);
    expect(r.calc.initialEscrow).toBe(0);
    expect(r.calc.totalClosingCosts).toBe(1976); // nothing for the lines others paid
    expect(r.state).toMatchObject({ closingYear: 2026, closingMonth: 3, closingDay: 13 });
    r.e.reopen(); matches(r.look()); sameEverywhere(r.look(), due);
  });
  it.each([[{}], [{ off: true }]])("a cash-out Closing Disclosure with a second lien, a card and impounds matches %o", (how) => {
    const r = run(CD_OUT, {}, how); const due = r.statement.balance;
    expect(due).toBeLessThan(0);
    matches(r); sameEverywhere(r, due);
    expect(r.calc).toMatchObject({ refiPayoffAmount: 402020.02, refiSecondPayoffAmt: 55555.55, refiThirdPayoffAmt: 0, refiDebtPayoffTotal: 9999.99 });
    expect(r.calc.initialEscrow).toBe(cents(429.3 + 2020.2 - 143.13));
    expect(r.calc.totalCredits).toBe(cents(777.77 + 33.33));
    r.e.reopen(); matches(r.look()); sameEverywhere(r.look(), due);
  });
  it("money sent to escrow on a refinance comes off what is left to bring, once", () => {
    const r = run({ ...CD_IN, lines: [...CD_IN.lines, L("Payoffs and Payments", "Borrower Funds to Close", null, 200000)] });
    matches(r); sameEverywhere(r, r.statement.balance);
    expect(r.calc.fundsIn).toBe(200000);
    expect(r.calc.cashNeeded).toBe(cents(1976 + 995.67 + 3131.31));
  });
  it("the payoff fills a current loan nobody entered, and Undo takes it out", () => {
    const r = run(CD_OUT);
    expect(r.state).toMatchObject({ refiCurrentBalance: 402020.02, refiPayoffFees: 0, refiSecondLien: true, refiSecondKind: "heloc", refiSecondBalance: 55555.55, refiSecondPlan: "payoff" });
    r.e.patch(Object.fromEntries(Object.keys(r.patch).map((k) => [k, r.saved[k] ?? null])));
    const now = r.e.save();
    Object.keys(r.patch).forEach((k) => expect(now[k] ?? null).toEqual(r.saved[k] ?? null));
  });
  it("a balance off the servicer's statement stays, and the payoff on screen is still the one paid", () => {
    const r = run(CD_IN, { refiCurrentBalance: 510000, refiCurrentRate: 6, refiHasStatement: true, refiPayoffFees: 300 });
    matches(r); sameEverywhere(r, r.statement.balance);
    expect(r.state).toMatchObject({ refiCurrentBalance: 510000, refiPayoffFees: 300 });
    expect(r.calc.refiPayoffAmount).toBe(512345.67);
    r.e.patch({ refiCurrentBalance: 450000 });
    expect(r.look().calc).toMatchObject({ settledOn: false, settledWhy: "paid" });
  });
  it("a lock saved before payoffs were split still matches", () => {
    const r = run(CD_OUT);
    const { payoff2, payoff3, payoffDebts, ...old } = r.state.settled;
    expect(payoff2 + payoff3 + payoffDebts).toBeGreaterThan(0);
    r.e.load({ ...r.e.save(), settled: normalizeSettled(old) });
    matches(r.look()); sameEverywhere(r.look(), r.statement.balance);
  });
  it("a refinance with no statement still reads its costs as cash to close", () => {
    const { calc } = run(CD_IN, { refiCurrentBalance: 510000 }, { lock: false });
    expect(calc.settledOn).toBe(false);
    expect(calc.cashToClose).toBe(calc.cashNeeded);
    expect(cents(calc.refiNetCredits)).toBe(cents(calc.totalCredits));
  });
  it("a refinance with two new loans counts both", () => {
    const t = { ...REFI, lines: [...REFI.lines, L("Financial", "Second Loan Proceeds", null, 40000)] };
    const r = run(t); matches(r);
    expect(r.calc.refiNetNewLoan).toBe(550000);
  });
  it("adds no certificate or month of dues of its own beside a statement", () => {
    const r = run(TRUTH, { propType: "Condo", hoa: 300 });
    expect(r.bp.phantom).toEqual([]);
    matches(r);
  });
  it("mortgage insurance on a conventional loan is a charge, not a bigger loan", () => {
    const r = run({ ...TRUTH, lines: [...TRUTH.lines, L("Loan Charges", "Mortgage Insurance Premium", 2222.22)] });
    matches(r);
    expect(r.calc.loan).toBe(400000);
  });

  it("an estimate that adds up is used like a final one; kept as advice, the Blueprint's own math stays", () => {
    matches(run(BUSY, { loanType: "VA" }, { estimated: true }));
    const own = run(BUSY, { loanType: "VA" }, { estimated: true, lock: false });
    expect(own.calc.settledOn).toBe(false);
    expect(own.state.settled).toBe(null);
    expect("settled" in own.e.save()).toBe(false); // no lock, nothing new saved
    matches(run(BUSY, { loanType: "VA" }, { estimated: true, lock: true, off: true }));
  });
  it("changing a term gives every figure back to the Blueprint; putting it back restores the match", () => {
    const r = run(BUSY, { loanType: "VA" });
    r.e.patch({ closingDay: 25 });
    expect(r.look().calc).toMatchObject({ settledOn: false, settledWhy: "date", fundsIn: 0 });
    r.e.patch(settledTerms(r.state.settled)); matches(r.look());
    r.e.patch({ salesPrice: 490000 }); expect(r.look().calc.settledWhy).toBe("price");
    r.e.patch(settledTerms(r.state.settled)); matches(r.look());
    r.e.patch({ settled: null }); expect(r.look().calc.settledOn).toBe(false);
  });
  it.each([[BUSY, "VA"], [REFI, "Conventional"]])("another rate, program or payoff gives the figures back, and putting it back restores them", (t, loanType) => {
    const r = run(t, { loanType, rate: 6.75 });
    const saved = r.e.save();
    const change = (o) => { r.e.load({ ...saved, ...o }); return r.look().calc; };
    expect(change({ rate: 9.75 })).toMatchObject({ settledOn: false, settledWhy: "rate" });
    expect(r.look().calc.prepaidInt).not.toBe(saved.settled.interest);
    r.e.patch(settledTerms(r.look().state.settled)); matches(r.look());
    expect(change({ loanType: "FHA" })).toMatchObject({ settledOn: false, settledWhy: "loanType" });
    if (!saved.isRefi) expect(r.look().calc.fhaUp).toBeGreaterThan(0);
    r.e.patch(settledTerms(r.look().state.settled)); matches(r.look());
    expect(change({ debts: [...(saved.debts || []), { id: 9, type: "Installment", balance: 4000, payoff: "Yes - at Escrow" }] })).toMatchObject({ settledOn: false, settledWhy: "paid" });
  });
  it("a loan that turns Jumbo by itself stays matched", () => {
    const big = { ...TRUTH, sale_price: 3000000, loan_amount: 2000000, lines: TRUTH.lines.map((l) => (/sale price/i.test(l.description) ? { ...l, debit: 3000000 } : /loan amount/i.test(l.description) ? { ...l, credit: 2000000 } : l)) };
    const r = run(big, { loanType: "Conventional", salesPrice: 900000, downPct: 20 }); matches(r);
    expect(r.look().state.loanType).toBe("Jumbo");
    r.e.reopen(); matches(r.look());
  });
  it("cash to close is what is left on every screen, with no jump when the deposit was already marked paid", () => {
    // The same loan with the deposit marked paid by hand, then matched.
    const before = run(TRUTH, { emdPaid: true, emdLocked: false, emdFlat: 10000 }, { estimated: true, lock: false });
    const was = before.calc;
    expect(was.emdCredit).toBe(10000);
    expect(was.cashNeeded).toBe(was.cashToClose);
    const { calc } = run(TRUTH);
    expect(calc.cashToClose).toBe(calc.balanceDue);
    expect(cents(calc.cashNeeded - calc.cashToClose)).toBe(10000);
    // What is left differs only by the parts that now come from the statement, never by the deposit.
    const own = (c) => c.dp + c.totalClosingCosts + c.totalPrepaidExp + c.payoffAtClosing;
    expect(cents((calc.cashToClose - own(calc)) - (was.cashToClose - own(was)))).toBe(0);
  });
  it("a cleared lock is written as null, so it comes off the saved scenario", () => {
    const r = run(TRUTH);
    r.e.patch({ settled: null });
    expect(r.e.save().settled).toBe(null);
    r.e.load(Object.fromEntries(Object.entries(r.saved)));
    expect("settled" in r.e.save()).toBe(false);
  });
  it("a fee changed by hand shows as the exact difference, in its own part", () => {
    const r = run(BUSY, { loanType: "VA" });
    r.e.patch({ escrowFee: 1500 });
    expect(r.look().own).toMatchObject({ match: false, diff: 56, off: [{ key: "C", diff: 56 }] });
  });
  it("Undo puts back every field, the price and date included", () => {
    const r = run(BUSY, { loanType: "VA" }, { off: true });
    r.e.patch(Object.fromEntries(Object.keys(r.patch).map((k) => [k, r.saved[k] ?? null])));
    const now = r.e.save();
    Object.keys(r.patch).forEach((k) => expect(now[k] ?? null).toEqual(r.saved[k] ?? null));
  });

  it("opening a saved scenario changes none of its fees or its closing date", () => {
    const fees = { escrowFee: 1777, titleInsurance: 1234, appraisalFee: 610, courierFee: 11, notaryFee: 22, loanTieInFee: 33, envProtectionLien: 44, closingYear: 2027, closingMonth: 2, closingDay: 3 };
    const a = createEngine(); a.load({ isRefi: false, salesPrice: 700000, downPct: 20, ...fees }); a.reopen();
    expect(a.read().state).toMatchObject(fees);
    // A refinance has no row for the itemized purchase lines: never a fee nobody can see.
    const b = createEngine(); b.load({ isRefi: true, salesPrice: 700000, refiNewLoanAmtOverride: 300000, ...fees, feesFrom: { kind: "settlement_statement", at: "2027-02-03" } }); b.reopen();
    expect(b.read().state).toMatchObject({ ...fees, courierFee: 0, notaryFee: 0, loanTieInFee: 0, envProtectionLien: 0 });
    const c = createEngine(); c.load({ isRefi: true, salesPrice: 700000, refiNewLoanAmtOverride: 300000, appraisalFee: 610, courierFee: 150, closingYear: 2027, closingMonth: 2, closingDay: 3 }); c.reopen();
    expect(c.read().state).toMatchObject({ appraisalFee: 610, courierFee: 0, closingYear: 2027, closingMonth: 2, closingDay: 3 });
  });
  it("a refinance keeps its saved title and escrow until its loan or state changes", () => {
    const base = { isRefi: true, salesPrice: 700000, propertyState: "California", refiNewLoanAmtOverride: 300000 };
    const e = createEngine();
    const fees = () => { const s = e.read().state; return [s.titleInsurance, s.escrowFee]; };
    e.load({ ...base, titleInsurance: 1234, escrowFee: 1777 });
    expect(fees()).toEqual([1234, 1777]);
    e.reopen(); expect(fees()).toEqual([1234, 1777]);
    e.load(e.save()); expect(fees()).toEqual([1234, 1777]);
    e.patch({ appraisalFee: 700 }); e.load({ ...base, titleInsurance: 1234, escrowFee: 1777 });
    e.set("refiNewLoanAmtOverride", 900000);
    const priced = fees();
    expect(priced).not.toEqual([1234, 1777]);
    e.reopen(); expect(fees()).toEqual(priced);
    // A new one arrives without them and is priced on the schedule at once.
    const fresh = createEngine(); fresh.load({ ...base, refiNewLoanAmtOverride: 900000 });
    expect([fresh.read().state.titleInsurance, fresh.read().state.escrowFee]).toEqual(priced);
  });
  it("switching to a refinance and back brings back a row only the refinance sheet hides", async () => {
    const own = JSON.stringify({ v: 2, refi: { fees: {}, hiddenFees: ["appraisalFee"] } });
    const e = createEngine({ storage: () => own });
    e.load({ isRefi: false, salesPrice: 700000, downPct: 20 });
    e.pickType(true); expect(e.read().state.hiddenFees).toContain("appraisalFee");
    e.pickType(false);
    expect(e.read().state.hiddenFees).not.toContain("appraisalFee");
    expect(e.read().state.appraisalFee).toBeGreaterThan(0);
  });
  it("switching the type by hand still applies that type's defaults", () => {
    const e = createEngine();
    e.load({ isRefi: false, salesPrice: 700000, downPct: 20, courierFee: 150, closingYear: 2027, closingMonth: 2, closingDay: 3 });
    e.pickType(true);
    const r = e.read().state;
    expect(r.courierFee).toBe(0);
    expect(r.closingDay === 3 && r.closingMonth === 2).toBe(false);
    e.pickType(false);
    expect(e.read().state.courierFee).toBe(150);
  });
  it("the payment takes the statement's monthly insurance and tax, the match does not move, and Undo puts them back", () => {
    const own = { annualIns: 2196, annualInsAuto: false, fixedAssessments: 1500, fixedAssessmentsAuto: false, taxRateLocked: false, taxBaseRateOverride: 1.2 };
    const truth = { ...TRUTH, lines: [...TRUTH.lines, L("Loan Charges", "County Property Taxes 4 mo @$456.78/mo", 1827.12)] };
    const r = run(truth, own); matches(r);
    expect([cents(r.calc.ins), cents(r.calc.monthlyTax)]).toEqual([100, 456.78]);
    expect(r.state.fixedAssessments).toBe(1500);
    r.e.reopen(); matches(r.look());
    expect(cents(r.look().calc.monthlyTax)).toBe(456.78);
    r.e.patch(Object.fromEntries(Object.keys(r.patch).map((k) => [k, r.saved[k] ?? null])));
    expect(r.e.read().state).toMatchObject(own);
    // An estimate kept as advice leaves the payment alone.
    expect(run(truth, own, { estimated: true, lock: false }).state).toMatchObject(own);
  });
  it("one column with everything under New Loans, debts among the charges, and the balance printed as Proceeds Payable", () => {
    const t = { ...TRUTH, lines: [...TRUTH.lines,
      L("NEW LOANS", "Interest, 08/19/26 to 09/01/26, 13 days @ $10.00", 130), L("NEW LOANS", "Lender Appraisal Credit", null, 600), L("NEW LOANS", "Aggregate Accounting Adjustment", null, 12.34),
      L("MISCELLANEOUS CHARGES", "Pay Consumer Debt Sample/CC", 432.1), L("MISCELLANEOUS CHARGES", "Supplemental", 88.8)] };
    const r = run(t); matches(r);
    expect(r.calc.payoffAtClosing).toBe(432.1);
    expect(r.calc.totalClosingCosts).toBe(run(TRUTH).calc.totalClosingCosts);
    r.e.reopen(); matches(r.look());
  });
  it("two errors that cancel are not a match", () => {
    const by = { fees: 100, credits: -100 };
    const r = reconcile({ by, linesDue: 0, printedDue: 0 }, { by: { fees: 150, credits: -150 }, due: 0, rest: 0 });
    expect(r.diff).toBe(0);
    expect(r.match).toBe(false);
  });
});
