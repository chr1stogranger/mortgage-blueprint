// Smoke test: the comparison must render to a real PDF, with four options
// broken down and more than four on the board.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { CompareDoc } from "./ComparePdf.jsx";
import { buildComparePdf, compareColsFrom } from "./comparePdf.js";

const opt = (name, down, isCurrent = false) => {
  const price = 1000000, loan = price * (1 - down / 100), pi = loan * 0.00665;
  return { name, isCurrent, state: { propertyAddress: "4934 Stoneridge Court, Oakland, California 94605", propertyTBD: false, city: "Oakland", propertyState: "California", propertyZip: "94605", propType: "Single Family", loanPurpose: "Purchase Primary" }, metrics: {
    isRefi: false, salesPrice: price, downPct: down, downAmt: price * down / 100, loan, rate: 7, term: 30, loanType: "Conventional",
    pi, monthlyTax: 1100, ins: 300, mi: down < 20 ? 250 : 0, hoaM: 0, monthlyPayment: pi + 1400 + (down < 20 ? 250 : 0),
    cashToClose: price * down / 100 + 20000, closingCosts: 15000, ltv: 1 - down / 100,
    costSeries: [15000, 1, 2, 3, 4, 15000 + loan * 0.33],
  } };
};

const LO = { loanOfficer: "Chris Granger", loNmls: "952015", loPhone: "(415) 987-8489", loEmail: "cgranger@xperthomelending.com", companyName: "Xpert Home Lending", companyNmls: "2179191" };
const LINK = "https://blueprint.realstack.app/?share=0123456789abcdef0123456789abcdef";
const pages = buf => (buf.toString("latin1").match(/\/Type\s*\/Page(?![s])/g) || []).length;
// Every row the breakdown can carry: points, HOA, mortgage insurance, rents.
const full = (name, down, isCurrent) => {
  const o = opt(name, down, isCurrent);
  Object.assign(o.metrics, { hoaM: 420, mi: 250, points: 9000, discountPts: 1, lenderCredit: 0, rentalIncome: 2500, unitRents: 2500 });
  return o;
};

describe("CompareDoc", () => {
  it("renders a PDF", async () => {
    const data = [opt("Conv. - 20% - 4934 Stoneridge Court", 20, true), opt("Conv. - 15% - 4934 Stoneridge Court", 15), opt("Conv. - 10% - 4934 Stoneridge Court", 10), opt("Conv. - 5% - 4934 Stoneridge Court", 5), opt("Conv. - 25% - 4934 Stoneridge Court", 25)];
    const cols = compareColsFrom(data, { key: "down", dir: "desc" });
    const doc = buildComparePdf({ ...cols, borrowerName: "Pat Borrower", sortLabel: "Sorted by down payment, highest first", link: LINK, lo: LO });
    const buf = await renderToBuffer(<CompareDoc data={doc} />);
    expect(buf.slice(0, 5).toString()).toBe("%PDF-");
    expect(buf.length).toBeGreaterThan(5000);
    expect(pages(buf)).toBe(1);
    if (process.env.PDF_OUT) (await import("node:fs")).writeFileSync(process.env.PDF_OUT, buf);
  }, 120000);

  // Conv. against FHA, 30 against 15 years: what differs leaves the header
  // and rides under each option's name on the board.
  it("says a loan type or term that differs per option, not up top", async () => {
    const fha = opt("FHA - 3.5% - 4934 Stoneridge Court", 3.5); fha.metrics.loanType = "FHA";
    const short = opt("Conv. - 20% - 15 yr - 4934 Stoneridge Court", 20); short.metrics.term = 15;
    const data = [opt("Conv. - 5% - 4934 Stoneridge Court", 5, true), fha, short];
    const doc = buildComparePdf({ ...compareColsFrom(data, { key: "down", dir: "desc" }), borrowerName: "Pat Borrower", link: LINK, lo: LO });
    expect(doc.facts.map(f => f.label)).not.toContain("Loan type");
    expect(doc.facts.map(f => f.label)).not.toContain("Term");
    expect(doc.board.rows.map(r => r.spec).sort()).toEqual(["Conventional · 15-yr fixed", "Conventional · 30-yr fixed", "FHA · 30-yr fixed"]);
    const buf = await renderToBuffer(<CompareDoc data={doc} />);
    expect(pages(buf)).toBe(1);
    if (process.env.PDF_OUT) (await import("node:fs")).writeFileSync(process.env.PDF_OUT.replace(".pdf", "-mixed.pdf"), buf);
  }, 120000);

  // Chris 2026-12-22: a real file with a points row ran one line onto page two.
  it("stays on one page with every row and a long board", async () => {
    for (const n of [4, 8, 12]) {
      const data = Array.from({ length: n }, (_, i) => full(`Conv. - ${3 + i * 2}% - 4934 Stoneridge Court`, 3 + i * 2, i === 0));
      const cols = compareColsFrom(data, { key: "down", dir: "desc" });
      const doc = buildComparePdf({ ...cols, borrowerName: "Pat Borrower", sortLabel: "Sorted by down payment, highest first", link: LINK, lo: LO, points: true });
      const buf = await renderToBuffer(<CompareDoc data={doc} />);
      if (process.env.PDF_OUT) (await import("node:fs")).writeFileSync(process.env.PDF_OUT.replace(".pdf", `-${n}.pdf`), buf);
      expect([n, pages(buf), doc.sections.reduce((t, x) => t + x.rows.length, 0) > 12]).toEqual([n, 1, true]);
    }
  }, 240000);
});
