import { describe, it, expect } from "vitest";
import { reoDti, reoNetsRent, reoPayIncludes, reoExtra, reoRow, reoMirrorLiens } from "./reoDti.js";

const mortgage = (over = {}) => ({ id: "m1", type: "Mortgage", monthly: 4501, linkedReoId: "1", ...over });
const home = (over = {}) => ({
  id: 1, occupancy: "Departing", propUse: "Primary", includesTI: true,
  payment: 4501, rentalIncome: 0, reoTax: 0, reoIns: 0, reoHoa: 0, ...over,
});

describe("reoNetsRent", () => {
  it("is true for an investment property, rented or not", () => {
    expect(reoNetsRent({ occupancy: "Invest.", propUse: "Investment", rentalIncome: 0 })).toBe(true);
  });
  it("is true for a departing home only once rent is typed in", () => {
    expect(reoNetsRent(home({ rentalIncome: 4500 }))).toBe(true);
    expect(reoNetsRent(home({ rentalIncome: 0 }))).toBe(false);
    expect(reoNetsRent(home({ rentalIncome: "" }))).toBe(false);
  });
  it("is false for a primary or second home even with rent on the row", () => {
    expect(reoNetsRent({ occupancy: "Primary", propUse: "Primary", rentalIncome: 2000 })).toBe(false);
    expect(reoNetsRent({ occupancy: "Second", propUse: "Second Home", rentalIncome: 2000 })).toBe(false);
  });
});

describe("reoDti", () => {
  it("a rented departing home nets 75% of rent against its linked mortgage", () => {
    // 6950 Chambers Drive: $4,500 rent, $4,501 payment, taxes and insurance in the payment.
    const out = reoDti([home({ rentalIncome: 4500 })], [mortgage()]);
    expect(out.reoInvestmentNet).toBeCloseTo(4500 * 0.75 - 4501, 6); // -1,126
    expect(out.reoPrimaryDebt).toBe(0);
    expect([...out.reoLinkedDebtIds]).toEqual(["m1"]); // not also counted as a debt
  });

  it("matches the same home filed as an investment", () => {
    const debts = [mortgage()];
    const departing = reoDti([home({ rentalIncome: 4500 })], debts);
    const invest = reoDti([home({ rentalIncome: 4500, occupancy: "Invest.", propUse: "Investment" })], debts);
    expect(departing.reoInvestmentNet).toBe(invest.reoInvestmentNet);
    expect([...departing.reoLinkedDebtIds]).toEqual([...invest.reoLinkedDebtIds]);
  });

  it("a departing home with no rent still counts its full payment", () => {
    const linked = reoDti([home()], [mortgage()]);
    expect(linked.reoInvestmentNet).toBe(0);
    expect(linked.reoPrimaryDebt).toBe(0);            // the mortgage stays in the debt list
    expect(linked.reoLinkedDebtIds.size).toBe(0);
    const unlinked = reoDti([home()], []);
    expect(unlinked.reoPrimaryDebt).toBe(4501);       // no debt row, so the REO payment counts
  });

  it("adds taxes, insurance and HOA when the payment leaves them out", () => {
    const row = home({ rentalIncome: 6000, includesTI: false, reoTax: 700, reoIns: 150, reoHoa: 50 });
    const out = reoDti([row], [mortgage({ monthly: 3000 })]);
    expect(out.reoInvestmentNet).toBeCloseTo(6000 * 0.75 - (3000 + 900), 6); // +600 income
  });

  it("skips a lien that is being paid off, and the subject property's row", () => {
    const paid = reoDti([home({ rentalIncome: 4500 })], [mortgage({ payoff: "Yes - at Escrow" })]);
    expect(paid.reoLinkedDebtIds.size).toBe(0);
    expect(paid.reoInvestmentNet).toBeCloseTo(4500 * 0.75 - 4501, 6); // falls back to the row's payment
    const subject = reoDti([{ id: 2, occupancy: "Primary (Subj)", propUse: "Primary", payment: 5000 }], []);
    expect(subject).toMatchObject({ reoInvestmentNet: 0, reoPrimaryDebt: 0 });
  });
});

describe("separate tax and insurance switches (reoPayIncludes / reoExtra / reoRow)", () => {
  // 123 Sample Way: $7,600 payment, $1,200 tax, $80 insurance, $700 HOA, $3,750 rent.
  const sj = { id: 9, occupancy: "Invest.", propUse: "Investment", payment: 7600, reoTax: 1200, reoIns: 80, reoHoa: 700, rentalIncome: 3750, value: 1050000, mortgageBalance: 1034000 };

  it("reads the old single flag as both, until a switch is set", () => {
    const debts = [mortgage()];
    expect(reoPayIncludes({ id: 1, includesTI: true }, debts)).toEqual({ tax: true, ins: true });
    expect(reoPayIncludes({ id: 1, includesTI: false }, debts)).toEqual({ tax: false, ins: false });
    expect(reoPayIncludes({ id: 1, includesTI: true, payIncludesTax: true, payIncludesIns: false }, debts)).toEqual({ tax: true, ins: false });
  });

  it("never has taxes or insurance in a payment when there is no loan", () => {
    // The home Chris sent: $400,000, $1,650 rent, nothing owed.
    const free = { id: 1, occupancy: "Invest.", propUse: "Investment", value: 400000, rentalIncome: 1650, payment: 0, mortgageBalance: 0, includesTI: true };
    expect(reoPayIncludes(free)).toEqual({ tax: false, ins: false });
    expect(reoPayIncludes({ ...free, payIncludesTax: true, payIncludesIns: true })).toEqual({ tax: false, ins: false });
    expect(reoRow(free)).toMatchObject({ noLien: true, freeClear: false, missing: ["tax", "insurance"] });
    const typed = { ...free, freeClear: true, reoTax: 200, reoIns: 90 };
    expect(reoRow(typed)).toMatchObject({ freeClear: true, pitia: 290, dti: 947.5, missing: [] });
    expect(reoDti([typed]).reoInvestmentNet).toBe(947.5);
    // A HELOC alone is a loan, but it never carries taxes or insurance.
    const heloc = [{ id: "h", type: "HELOC", monthly: 100, linkedReoId: "1" }];
    expect(reoRow(typed, heloc)).toMatchObject({ freeClear: false, taxIn: false, expenses: 390 });
    // Linking a mortgage outranks the mark.
    expect(reoRow({ ...free, freeClear: true }, [mortgage()])).toMatchObject({ freeClear: false, taxIn: true, insIn: true, missing: [] });
  });

  it("counts a HELOC typed on the row, and lets a linked one take its place", () => {
    const r = { id: 1, occupancy: "Invest.", propUse: "Investment", value: 400000, rentalIncome: 1650, includesTI: true, freeClear: true, reoTax: 200, reoIns: 90, helocPayment: 150, helocBalance: 30000 };
    const c = reoRow(r);
    expect(c).toMatchObject({ noMortgage: true, freeClear: false, helocPmt: 150, liens: 30000, equity: 370000, expenses: 440, pitia: 290, taxIn: false });
    expect(reoDti([r]).reoInvestmentNet).toBeCloseTo(c.dti, 6);
    // Beside a linked mortgage it is added to it.
    const m = reoRow(r, [mortgage({ monthly: 1000, balance: 100000 })]);
    expect(m.expenses).toBe(1000 + 150 + (m.taxIn ? 0 : 200) + (m.insIn ? 0 : 90));
    expect(reoDti([r], [mortgage({ monthly: 1000, balance: 100000 })]).reoInvestmentNet).toBeCloseTo(m.dti, 6);
    // Linked from Debts, which also copies it onto the row: counted once.
    const h = [{ id: "h", type: "HELOC", monthly: 300, balance: 50000, linkedReoId: "1" }];
    const l = reoRow({ ...r, payment: 300, mortgageBalance: 50000 }, h);
    expect(l).toMatchObject({ pi: 0, helocPmt: 300, liens: 50000, expenses: 590 });
    expect(reoDti([{ ...r, payment: 300, mortgageBalance: 50000 }], h).reoInvestmentNet).toBeCloseTo(l.dti, 6);
  });

  it("counts a typed mortgage beside a linked HELOC, in the row and in DTI", () => {
    const h = [{ id: "h", type: "HELOC", monthly: 300, balance: 50000, linkedReoId: "1" }];
    const r = { id: 1, occupancy: "Invest.", propUse: "Investment", rentalIncome: 4000, payment: 2000, mortgageBalance: 250000, payIncludesTax: true, payIncludesIns: true };
    expect(reoRow(r, h)).toMatchObject({ pi: 2000, helocPmt: 300, liens: 300000, expenses: 2300, dti: 700 });
    expect(reoDti([r], h).reoInvestmentNet).toBe(700);
    const home2 = { ...r, occupancy: "Second", propUse: "Second Home" };
    expect(reoDti([home2], h).reoPrimaryDebt).toBe(2000); // the HELOC is in the debt list
    // Linking, editing and unlinking the HELOC leave the typed mortgage alone.
    const off = [{ ...h[0], linkedReoId: "" }];
    expect(reoMirrorLiens(r, off, h)).toMatchObject({ payment: 2000, mortgageBalance: 250000 });
    expect(reoMirrorLiens(r, h, [{ ...h[0], monthly: 350 }])).toMatchObject({ payment: 2000 });
    expect(reoMirrorLiens(r, h, off)).toMatchObject({ payment: 2000, mortgageBalance: 250000 });
    // A linked mortgage is the record; unlinked, its copy goes with it.
    const m = [{ id: "m", type: "Mortgage", monthly: 1900, balance: 240000, linkedReoId: "1" }];
    const on = reoMirrorLiens(r, [], m);
    expect(on).toMatchObject({ payment: 1900, mortgageBalance: 240000 });
    expect(reoMirrorLiens(on, m, [])).toMatchObject({ payment: 0, mortgageBalance: 0 });
  });

  it("assumes nothing about a payment typed on the row, and keeps an older row's answer", () => {
    const row = { id: 1, payment: 2000, includesTI: true };
    expect(reoPayIncludes(row)).toEqual({ tax: false, ins: false });
    expect(reoPayIncludes({ ...row, payIncludesTax: true })).toEqual({ tax: true, ins: false });
    expect(reoPayIncludes({ ...row, reoTax: 300 })).toEqual({ tax: true, ins: false });      // typed, then marked included
    expect(reoPayIncludes({ ...row, reoTax: 300, payIncludesTax: false })).toEqual({ tax: false, ins: false });
  });

  it("adds only what the payment leaves out, and HOA always", () => {
    expect(reoExtra({ ...sj, payIncludesTax: false, payIncludesIns: false })).toBe(1980);
    expect(reoExtra({ ...sj, payIncludesTax: true, payIncludesIns: false })).toBe(780);
    expect(reoExtra({ ...sj, payIncludesTax: false, payIncludesIns: true })).toBe(1900);
    expect(reoExtra({ ...sj, payIncludesTax: true, payIncludesIns: true })).toBe(700);
    expect(reoExtra({ ...sj, includesTI: true })).toBe(700); // HOA is never in the payment
  });

  it("works a rental out: Total PITIA, 75% of gross rent, the DTI figure", () => {
    const c = reoRow({ ...sj, payIncludesTax: false, payIncludesIns: false }, []);
    expect(c.pitia).toBe(9580);
    expect(c.rentCounted).toBe(2812.5);
    expect(c.dti).toBe(-6767.5);
    expect(c.cashFlow).toBe(-5830);
    expect(c.equity).toBe(16000);
  });

  it("agrees with the engine's total for the same rows", () => {
    const rows = [
      { ...sj, payIncludesTax: true, payIncludesIns: false },
      { id: 10, occupancy: "Departing", propUse: "Primary", payment: 3000, reoTax: 500, reoIns: 100, reoHoa: 50, rentalIncome: 4000, payIncludesTax: false, payIncludesIns: true },
      { id: 11, occupancy: "Second", propUse: "Second Home", payment: 2000, reoHoa: 300, includesTI: true },
    ];
    const eng = reoDti(rows, []);
    const sum = rows.reduce((s, r) => s + reoRow(r, []).dti, 0);
    expect(eng.reoInvestmentNet - eng.reoPrimaryDebt).toBeCloseTo(sum, 6);
  });

  it("gives a primary or second home no rent offset, and a subject row nothing", () => {
    expect(reoRow({ id: 1, occupancy: "Second", propUse: "Second Home", payment: 2000, rentalIncome: 1500, includesTI: true }, []).dti).toBe(-2000);
    expect(reoRow({ id: 2, occupancy: "Primary (Subj)", propUse: "Primary", payment: 5000 }, []).dti).toBe(0);
  });

  it("takes the payment and balance from linked liens", () => {
    const debts = [
      { id: "m", type: "Mortgage", monthly: 7600, balance: 1034000, linkedReoId: "9" },
      { id: "h", type: "HELOC", monthly: 300, balance: 40000, linkedReoId: "9" },
    ];
    const c = reoRow({ ...sj, payment: 0, mortgageBalance: 0, payIncludesTax: true, payIncludesIns: true }, debts);
    expect(c.pi).toBe(7600);
    expect(c.expenses).toBe(7600 + 700 + 300);
    expect(c.liens).toBe(1074000);
  });
});
