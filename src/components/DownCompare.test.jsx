import React from "react";
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import DownCompare from "./DownCompare.jsx";
import { LIGHT } from "../lib/theme.js";
import { downColumns, pricedAt } from "../lib/downPricing.js";
import { getUwmPmiRate } from "../lib/uwmPmi.js";

// William Morthel's four sheets, borrower prices (comp in).
const LIMITS = { confLimit: 870_000, highBalLimit: 1_300_000 };
const at = (loan) => pricedAt({ loan, price: 1_000_000, limits: LIMITS });
const rungs = (a, b, c) => [{ rate: 7.625, pts: a }, { rate: 7.125, pts: b }, { rate: 6.625, pts: c }];
const ladder = {
  rungs: rungs(-1.275, -0.002, 1.475), priced: at(800_000), product: "Conventional Elite",
  alts: [{ ...at(850_000), rungs: rungs(-1.135, 0.138, 1.615) }, { ...at(900_000), rungs: rungs(0.38, 1.553, 2.98) }, { ...at(950_000), rungs: rungs(0.38, 1.553, 2.98) }],
};

describe("DownCompare", () => {
  it("draws the four down payments at the rate in use, with the text, and no comp", () => {
    const html = renderToStaticMarkup(
      <DownCompare T={LIGHT} cols={downColumns(ladder)} rate={7.125} term={30} limits={LIMITS} first="William" price={1_000_000}
        miRate={(c) => getUwmPmiRate({ ltv: c.ltv / 100, fico: 774, borrowers: 1, termYears: 30, occupancy: "primary" })}
        cashAt={({ loan, pts }) => 1_000_000 - loan + 20_000 + (loan * pts) / 100} pmi={{ source: "radian", setSource: () => {} }} onUse={() => {}} />,
    );
    for (const s of ["20% down", "5% down", "Cost at 7.125%", "$14,753.50", "$6,550.75", "$150.42", "0.19% a year", "No points", "Use UWM", "Hi William", "passes the conforming limit"]) expect(html).toContain(s);
    expect(html).not.toMatch(/1\.900|comp\b/i);
  });
});
