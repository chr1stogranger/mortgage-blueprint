import { describe, it, expect } from "vitest";
import { statedHoa } from "./settlementHoa.js";
import { statementFromReading, buildPlan, planPatch, statedMonthly, monthlyFields, PATCH_KEYS } from "./settlement.js";
import { BUYER_SAMPLE } from "./settlement.sample.js";

// Every name and figure here is made up.
const L = (section, description, debit, credit = null) => ({ section, description, debit, credit });
/** The sample statement with more charges on it (or its insurance swapped), its totals still right. */
const withLines = (more, { drop = null, ...extra } = {}) => {
  const lines = [...BUYER_SAMPLE.lines.filter((l) => !drop?.test(l.description)), ...more], at = (k) => Math.round(lines.reduce((t, l) => t + (l[k] || 0), 0) * 100) / 100;
  const debit = at("debit"), credit = at("credit"), due = Math.round((debit - credit) * 100) / 100;
  return statementFromReading({ ...BUYER_SAMPLE, lines, subtotal_debit: debit, subtotal_credit: credit, due_from_buyer: due > 0 ? due : null, due_to_buyer: due < 0 ? -due : null, ...extra }).statement;
};
const HOA = "Homeowners Association", PRO = "Prorations/Adjustments";
const hoa = (...lines) => statedHoa(withLines(lines));
const row = (s, key, opts) => buildPlan(s, opts).monthly.find((m) => m.key === key);

describe("the monthly HOA dues off a statement", () => {
  it("a named month's dues are a month; two associations in one month add up", () => {
    expect(hoa(L(HOA, "HOA Dues August", 210))).toMatchObject({ amount: 210, parts: [210], how: "printed" });
    expect(hoa(L(HOA, "HOA Dues August", 120.25), L(HOA, "HOA Dues August", 480.5))).toMatchObject({ amount: 600.75, parts: [120.25, 480.5] });
    expect(hoa(L(HOA, "Dues for Next Month", 210)).amount).toBe(210);
  });
  it("the same dues for two months are one association", () => {
    expect(hoa(L(HOA, "April Dues", 330), L(HOA, "March Dues", 330))).toMatchObject({ amount: 330, parts: [330] });
    expect(hoa(L(PRO, "HOA Dues 08/20/26 to 09/01/26 Monthly at $300.00", 116.13), L(HOA, "September HOA Dues", 300)).amount).toBe(300);
  });
  it("a printed rate is taken at its period", () => {
    expect(hoa(L(PRO, "HOA Dues 8/27/2026 to 7/1/2027 @ $480.00/Year", 405.04)).amount).toBe(40);
    expect(hoa(L(PRO, "HOA Dues Semi-Annually at $1,500.00", 700)).amount).toBe(250);
    expect(hoa(L(PRO, "HOA Dues Quarterly at $600.00", 100)).amount).toBe(200);
    expect(hoa(L(HOA, "HOA Dues $138.00/monthly - 2 mos collected upfront", 276)).amount).toBe(138);
    expect(hoa(L(HOA, "HOA Dues for 6 months (07/01/26 to 01/01/27)", 1500)).amount).toBe(250);
  });
  it("a split with the seller is worked out from its days, and gives way to a printed month", () => {
    expect(hoa(L(PRO, "HOA 05/06/26 to 06/01/26", 260))).toMatchObject({ amount: 310, how: "split" }); // 26 of 31 days
    expect(hoa(L(PRO, "HOA Proration 03/11/26 to 04/01/26, 20 days @ $10.00", 200), L(HOA, "April Dues", 300))).toMatchObject({ amount: 300, parts: [300], how: "printed" });
    expect(hoa(L(PRO, "HOA Proration 03/01/26 to 04/01/26", null, 300)).amount).toBe(300); // back to the buyer, a whole month
  });
  it("one-time charges, the transfer fee and other bills are never dues", () => {
    const s = withLines([L(HOA, "HOA Transfer Fee", 350), L(HOA, "HOA Move-In Fee", 100), L(HOA, "HOA Documents", 90), L(HOA, "HOA Certification Fee", 200), L(HOA, "HOA Capital Contribution", 900), L(HOA, "HOA Special Assessment", 4000),
      L(PRO, "HOA Insurance 05/29/26 to 09/27/26", 300), L(PRO, "Sewer Dues 05/01/26 to 07/01/26", 80)]);
    expect(statedHoa(s)).toMatchObject({ amount: null, seen: false });
    expect(row(s, "hoa")).toBeUndefined(); expect(buildPlan(s).hoaUnclear).toBe(false);
  });
  it("no period: nothing is offered, and the review says dues were seen", () => {
    for (const lines of [[L(HOA, "HOA Dues", 640)], [L(HOA, "Collect the remainder of month - HOA Dues COE-09/30/26", 133.69)],
      [L(PRO, "HOA Dues 08/20/26 to 09/01/26 Monthly at $300.00", 116), L(HOA, "October HOA Dues", 700)]]) { // two figures, no period in common
      const p = buildPlan(withLines(lines)); expect(p.monthly.some((m) => m.key === "hoa")).toBe(false); expect(p.hoaUnclear).toBe(true);
    }
    // Another line settles it.
    expect(hoa(L(HOA, "Remainder of month - HOA Dues", 133.69), L(HOA, "HOA Dues $138.00/monthly", 276)).amount).toBe(138);
  });
  const s = withLines([L(HOA, "HOA Dues August", 120), L(HOA, "HOA Dues August", 480), L(HOA, "HOA Transfer Fee", 350)]);
  it("fills a blank, keeps a figure somebody has, and is not offered when it agrees", () => {
    expect(row(s, "hoa", { hoa: 0 })).toEqual({ key: "hoa", amount: 600, use: true, of: [120, 480] });
    expect(row(s, "hoa", { hoa: 450 }).use).toBe(false);
    expect(row(s, "hoa", { hoa: 450, monthly: { hoa: true } }).use).toBe(true);
    expect(row(s, "hoa", { hoa: 0, monthly: { hoa: false } }).use).toBe(false);
    expect(row(s, "hoa", { hoa: 600 })).toBeUndefined();
    expect(PATCH_KEYS).toContain("hoa"); // Undo puts it back
    expect(planPatch(buildPlan(s), s, {}).hoa).toBe(600);
    expect("hoa" in planPatch(buildPlan(s, { hoa: 450 }), s, {})).toBe(false);
  });
  it("the transfer fee takes its own row once there are dues, and its own custom row while there are none", () => {
    const taken = planPatch(buildPlan(s), s, {}), left = planPatch(buildPlan(s, { monthly: { hoa: false } }), s, {});
    expect(taken.hoaTransferFee).toBe(350); expect(taken.customFees.some((f) => f.amount === 350)).toBe(false);
    expect(left.hoaTransferFee).toBe(0); expect(left.customFees.some((f) => f.amount === 350 && f.section === "H")).toBe(true);
  });
  it("a statement that does not add up starts on Keep mine", () => {
    expect(row({ ...s, sumsOk: false }, "hoa").use).toBe(false);
  });
});

describe("the insurance off a premium", () => {
  const INS = /Insurance Premium|Homeowner's Insurance/;
  const premium = (...lines) => withLines(lines, { drop: INS });
  const m = (s) => statedMonthly(s);
  it("a year's premium with no impounds is the annual figure, on a purchase and a refinance", () => {
    const s = premium(L("Miscellaneous", "Homeowner's Insurance Premium 12 months", 3100.01));
    expect(row(s, "ins")).toEqual({ key: "ins", amount: 258.33, use: true, from: "premium", year: 3100.01 });
    expect(planPatch(buildPlan(s), s, {})).toMatchObject({ annualIns: 3100.01, annualInsAuto: false });
    expect(monthlyFields({ ...buildPlan(s), type: "refi" }).refiAnnualIns).toBe(3100.01);
    expect(row(s, "ins", { monthlyNow: { ins: 258.33 } })).toBeUndefined();
  });
  it("counts what was paid outside closing: part of it in the line, or all of it apart", () => {
    const part = premium(L("Miscellaneous", "Homeowner's Insurance Premium $400.00 paid outside closing by Buyer", 1200));
    expect(m(part).insurance).toEqual({ from: "premium", year: 1600, outside: 400 });
    const read = [{ description: "Homeowner's Insurance Premium", amount: 2400 }];
    const poc = withLines([], { drop: INS, insurance_paid_outside: read });
    expect(m(poc)).toMatchObject({ ins: 200, insurance: { from: "premium", year: 2400, outside: 2400 } });
    expect(poc.lines.some((l) => l.debit === 2400)).toBe(false); expect(poc.sumsOk).toBe(true); // never in a sum
    // The reader copied the outside part in both places.
    expect(m(withLines([L("Miscellaneous", "Homeowner's Insurance Premium $400.00 POC", 1200)], { drop: INS, insurance_paid_outside: [{ description: "Homeowner's Insurance Premium", amount: 400 }] })).insurance.year).toBe(1600);
    expect(statementFromReading({ ...BUYER_SAMPLE, insurance_paid_outside: [{ description: "Appraisal", amount: 600 }] }).statement.outside).toEqual([]);
  });
  it("two policies add up; part of a year or part of a premium is left alone", () => {
    expect(m(premium(L("Miscellaneous", "Hazard Insurance", 1200), L("Miscellaneous", "Fire Insurance Premium", 600))).ins).toBe(150);
    expect(m(premium(L("Miscellaneous", "Homeowner's Insurance Premium 6 months", 900))).ins).toBe(null);
    expect(m(premium(L("Miscellaneous", "Homeowner's Insurance Premium balance", 900))).ins).toBe(null);
  });
  const reserve = L("Impounds", "Homeowner's Insurance 3 mo(s) @$250.00/mo", 750);
  it("the printed premium beats the impound line's twelve months", () => {
    expect(row(premium(reserve, L("Miscellaneous", "Homeowner's Insurance Premium", 3024)), "ins")).toEqual({ key: "ins", amount: 252, use: true, from: "premium", year: 3024, held: 250 }); // $2 a month apart
    // However far apart, when the line prints its twelve months.
    expect(row(premium(reserve, L("Miscellaneous", "Homeowner's Insurance Premium (12 mo.)", 1200)), "ins")).toEqual({ key: "ins", amount: 100, use: true, from: "premium", year: 1200, held: 250 });
    // The same month to the cent: the year is still the premium's, outside part and all.
    const cent = premium(L("Impounds", "Homeowner's Insurance 3 mo(s) @$83.33/mo", 249.99), L("Miscellaneous", "Homeowner's Insurance Premium $400.00 POC", 600));
    expect(row(cent, "ins")).toEqual({ key: "ins", amount: 83.33, use: true, from: "premium", year: 1000, outside: 400 });
    expect(monthlyFields(buildPlan(cent), {}).annualIns).toBe(1000);
  });
  it("a premium is offered by the year: more than a few cents off what the scenario has", () => {
    const s = premium(reserve, L("Miscellaneous", "Homeowner's Insurance Premium", 3024));
    const offered = (ins) => buildPlan(s, { monthlyNow: { ins } }).monthly.some((x) => x.key === "ins");
    expect(offered(3000 / 12)).toBe(true); // the impound line's, already here
    expect(offered(3023.5 / 12)).toBe(true);
    expect(offered(3024 / 12)).toBe(false); expect(offered(3023.96 / 12)).toBe(false);
  });
  it("a premium far off the impound line that prints no months may be part of a bill: both are shown", () => {
    expect(row(premium(reserve, L("Miscellaneous", "Homeowner's Insurance Premium", 1200)), "ins")).toEqual({ key: "ins", amount: 250, use: true, other: { month: 100, year: 1200 } });
  });
  it("wind and hail, flood, earthquake and an association's policy are never the homeowner's premium, alone or not", () => {
    const s = premium(L("Miscellaneous", "Homeowner's Insurance Premium", 2400), L("Miscellaneous", "Flood Insurance Premium", 900), L("Miscellaneous", "Earthquake Insurance Premium", 700), L("Miscellaneous", "HOA Master Insurance", 500));
    expect(m(s)).toMatchObject({ ins: 200, insurance: { year: 2400, apart: true } });
    expect(m(premium(reserve, L("Impounds", "Flood Insurance 3 mo(s) @$50.00/mo", 150)))).toMatchObject({ ins: 250, insurance: { apart: true } });
    ["Wind and Hail Insurance Premium (12 mo.)", "Windstorm Insurance Premium", "Windstorm Policy", "Hail Insurance", "Hurricane Insurance Premium", "Flood Insurance Premium", "Earthquake Insurance"].forEach((name) => {
      const alone = premium(L("Miscellaneous", name, 900));
      expect(alone.lines.find((l) => l.debit === 900).role, name).toBe("premium");
      expect(m(alone), name).toMatchObject({ ins: null, apartOnly: true });
      expect(buildPlan(alone).insApart).toBe(true); expect(row(alone, "ins")).toBe(undefined);
      // Printed as paid outside closing, beside a blank homeowner's line.
      expect(m(withLines([], { drop: INS, insurance_paid_outside: [{ description: name, amount: 900 }] })).ins, name).toBe(null);
    });
    expect(m(premium(L("Miscellaneous", "Homeowner's Insurance Premium", 2400), L("Miscellaneous", "Wind and Hail Insurance Premium", 900)))).toMatchObject({ ins: 200, insurance: { apart: true }, apartOnly: false });
    expect(m(premium(L("Miscellaneous", "Windsor Mutual Homeowner's Insurance Premium", 1200))).ins).toBe(100);
  });
});
