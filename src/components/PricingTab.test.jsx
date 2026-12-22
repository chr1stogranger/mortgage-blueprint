import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("../apiBase", () => ({ apiUrl: (p) => p }));
vi.mock("../api.js", () => ({ authFetch: async () => ({}) }));
vi.mock("../lib/useLenderSheet.js", () => ({ useLenderSheet: () => ({ sheet: null, where: "device" }) }));
import PricingTab from "./PricingTab.jsx";
import { LIGHT } from "../lib/theme.js";
import { pricedAt, progKey, bookForScenario } from "../lib/downPricing.js";

const LIMITS = { confLimit: 870_000, highBalLimit: 1_300_000 };
const f = { price: 1_000_000, loanType: "Conventional", term: 30, occ: "Purchase Primary", prop: "Single Family" };
const rows = (a, b, c) => [{ rate: 7.625, final: a }, { rate: 7.125, final: b }, { rate: 6.625, final: c }];
const book = {
  comp: { mode: "pts", pts: 1.9, usd: 0, paidBy: "borrower" }, keep: 0, offRates: false,
  sheets: [
    { id: "a", shot: "image", sheetLoan: 800_000, product: "CONVENTIONAL ELITE", asOf: "2026-12-15", f: { ...f, cls: "Conforming" }, rows: rows(-3.175, -1.902, -0.425) },
    { id: "b", sheetLoan: 950_000, product: "CONV HIGH BALANCE MI", asOf: "2026-12-16", f: { ...f, cls: "High Balance" }, rows: rows(-1.52, -0.347, 1.08) },
  ],
};
const Note = ({ label, title, children, action }) => <div>{label}|{title}|{children}{action}</div>;
const draw = (loan, ladder, kind = f, sw = null) => {
  const now = pricedAt({ loan, price: 1_000_000, limits: LIMITS, prog: progKey(kind) });
  return renderToStaticMarkup(
    <PricingTab T={LIGHT} Note={Note} clientName="Test Five Eight" borrowerId="11111111-2222-4333-8444-555555555555" pricingSwitch={sw} book={{ sheet: book, where: "file", by: "Chris Granger", at: "2026-12-21T20:00:00Z", save: () => {} }}
      rateLadder={ladder} setRateLadder={() => {}} scenario={{ id: "x", name: "Conv 20%", loan, limits: LIMITS, now, f: kind }} />,
  );
};

describe("PricingTab", () => {
  it("lists the file's sheets by kind of loan and says which one the open scenario pulls", () => {
    const now = pricedAt({ loan: 950_000, price: 1_000_000, limits: LIMITS, prog: progKey(f) });
    const pull = bookForScenario(book, now, null);
    const html = draw(950_000, { ...pull, book: true });
    for (const s of ["Pricing · Test Five Eight", "LOAN OFFICERS ONLY", "Conventional · 30-year · Primary · Single Family", "20% down", "5% down", "$950,000 loan · High Balance", "priced 12/15/2026", "from different days", "This scenario · priced", "Pulls the 5% down sheet", "this scenario uses it", "closest to no points", "View screenshot"]) expect(html).toContain(s);
    expect(html.match(/View screenshot/g)).toHaveLength(1); // only the sheet that kept one
  });

  it("says so when no sheet fits, and when a scenario keeps its own rates", () => {
    expect(draw(900_000, { rungs: [] })).toContain("This scenario · no sheet fits");
    expect(draw(800_000, { rungs: [{ rate: 7, pts: 0 }] })).not.toContain("its own rates"); // the tab's sheet wins
    expect(draw(800_000, { rungs: [] }, { ...f, prop: "Condo" })).toMatch(/no sheet fits.*on Conventional · 30-year · Primary · Condo/);
  });

  it("offers Rate sheet | Manual on the open scenario", () => {
    const on = draw(800_000, { rungs: [], book: true }, f, { manual: false, set: () => {} });
    expect(on).toContain("Rate sheet"); expect(on).toContain(">Manual<");
    const off = draw(800_000, { rungs: [{ rate: 7, pts: 0 }], manual: true }, f, { manual: true, set: () => {} });
    expect(off).toContain("This scenario · manual pricing");
    expect(off).toMatch(/aria-checked="true"[^>]*>Manual</);
  });
});
