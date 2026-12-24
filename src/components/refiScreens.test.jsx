import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CashToCloseSummary from "./CashToCloseSummary.jsx";
import RefiVerdict from "./RefiVerdict.jsx";
import { refiCashTable } from "../lib/refiUpfront.js";
import { prebuiltVerdict } from "../lib/prebuiltRefi.js";

const T = { card: "#fff", cardBorder: "#ddd", blue: "#3B6BF5", band: { background: "#0B2545" }, sumGood: "#B4FBE2" };
const fmt = (v) => `${v < 0 ? "-" : ""}$${Math.abs(Math.round(v)).toLocaleString("en-US")}`;
const text = (el) => renderToStaticMarkup(el).replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");

describe("a refinance's Cash To Close card", () => {
  it("shows the financed fee and the refund beside the payoff", () => {
    const calc = { refiNetNewLoan: 407000, fhaUp: 7000, refiNetUpfrontFee: 7000, refiNetUpfrontRefund: 500, refiNetPayoff: 400500, refiNetClosingCosts: 9000, refiNetPrepaids: 4000, refiNetCredits: 0, refiEstCashOut: -13000 };
    const t = text(<CashToCloseSummary T={T} ACCENT="#3B6BF5" fmt={fmt} refi={refiCashTable(calc)} />);
    expect(t).toContain("FHA Upfront MIP (financed)|−|$7,000");
    expect(t).toContain("Old FHA Upfront MIP Refund|+|$500");
    expect(t).toContain("Old Loan Payoff|−|$400,500");
    expect(t).toContain("Estimated Cash to Close");
  });
  it("says what is brought in to hold the loan at its insurance step", () => {
    const calc = { refiNetNewLoan: 702000, refiNetPayoff: 704884, refiNetClosingCosts: 7000, refiEstCashOut: -9884, refiCapShort: 2884, refiCapLtv: 90 };
    const t = text(<CashToCloseSummary T={T} ACCENT="#3B6BF5" fmt={fmt} refi={refiCashTable(calc)} />);
    expect(t).toMatch(/\$704,884\|Brought in to keep the loan at 90% LTV: \$2,884/);
  });
  it("a purchase still lists its own rows", () => {
    const t = text(<CashToCloseSummary T={T} ACCENT="#3B6BF5" fmt={fmt} downPayment={100000} closingCosts={9000} prepaids={4000} credits={3000} />);
    expect(t).toContain("Down Payment");
    expect(t).toContain("Estimated Cash To Close");
    expect(t).not.toContain("Old Loan Payoff");
  });
});

describe("the verdict at a rate nobody can have today", () => {
  const calc = { refiTest1Pass: true, refiTest2Pass: true, refiTest3Pass: true, refiTestScore: 3, refiPiMiSavings: 311, refiBreakevenMonths: 20, refiCurRateEff: 6.625, refiEstCashOut: -9000, refiNetCashInHand: -9000 };
  const at = (pre) => text(<RefiVerdict T={T} fmt={fmt} calc={calc} rate={6.125} term={30} refiPurpose="Rate/Term" would={prebuiltVerdict(pre, calc)} />);
  it("says would, never all clear; priced, it reads as before", () => {
    const on = at({ on: true, rate: 6.125 });
    expect(on).toMatch(/if rates reach 6\.125%/);
    expect(on).toMatch(/would be saved/);
    expect(on).not.toMatch(/all clear|the verdict/);
    expect(at({ on: false, rate: 6.125 })).toMatch(/the verdict.*all clear/);
    expect(prebuiltVerdict({ on: true, rate: 6.125 }, calc)).toEqual({ head: "At 6.125% this refinance would pass 3 of 3", line: "It would save $311 a month and break even in 20 months." });
  });
});
