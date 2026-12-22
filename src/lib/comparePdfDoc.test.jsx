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

describe("CompareDoc", () => {
  it("renders a PDF", async () => {
    const data = [opt("Conv. - 20% - 4934 Stoneridge Court", 20, true), opt("Conv. - 15% - 4934 Stoneridge Court", 15), opt("Conv. - 10% - 4934 Stoneridge Court", 10), opt("Conv. - 5% - 4934 Stoneridge Court", 5), opt("Conv. - 25% - 4934 Stoneridge Court", 25)];
    const cols = compareColsFrom(data, { key: "down", dir: "desc" });
    const doc = buildComparePdf({ ...cols, borrowerName: "Pat Borrower", sortLabel: "Sorted by down payment, highest first", link: "https://blueprint.realstack.app/?share=0123456789abcdef0123456789abcdef",
      lo: { loanOfficer: "Chris Granger", loNmls: "952015", loPhone: "(415) 987-8489", loEmail: "cgranger@xperthomelending.com", companyName: "Xpert Home Lending", companyNmls: "2179191" } });
    const buf = await renderToBuffer(<CompareDoc data={doc} />);
    expect(buf.slice(0, 5).toString()).toBe("%PDF-");
    expect(buf.length).toBeGreaterThan(5000);
    if (process.env.PDF_OUT) (await import("node:fs")).writeFileSync(process.env.PDF_OUT, buf);
  }, 120000);
});
