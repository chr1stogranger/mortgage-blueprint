import React from "react";
import { describe, it, expect, vi, afterAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.stubGlobal("window", { location: { origin: "http://localhost", search: "" }, innerWidth: 375 }); // a phone
const { default: SettlementFees } = await import("./SettlementFees.jsx");
afterAll(() => vi.unstubAllGlobals());

const T = new Proxy({}, { get: (_, k) => (k === "plaid" ? false : "#123456") });
const fmt2 = (v) => `$${Number(v).toFixed(2)}`;
const terms = { interest: 1, impounds: 1, premium: 1 };
const strip = (estimated, extra = {}) => renderToStaticMarkup(<SettlementFees T={T} fmt={fmt2} fmt2={fmt2}
  feesFrom={{ kind: "settlement_statement", estimated, date: "2026-11-18", loan: 0, price: 0, at: "x" }}
  settled={{ why: null, estimated, terms, check: { match: true, due: 100, diff: 0, off: [] }, ...extra }} />);

describe("the strip above the fees", () => {
  it("a final statement is settled and matches", () => {
    const h = strip(false);
    expect(h).toContain("Final settlement statement · settled 11/18/2026");
    expect(h).toContain("Matches escrow to the cent");
    expect(h).not.toMatch(/estimate/i);
  });
  it("an estimate never says settled and stays marked", () => {
    const h = strip(true);
    expect(h).toContain("estimated closing 11/18/2026");
    expect(h).toContain("escrow&#x27;s estimate");
    expect(h).toContain("Not final");
    expect(h).not.toContain("settled 11");
  });
  it("is stacked, with buttons a thumb can hit, until it has been measured", () => {
    const h = strip(false, { why: "rate" });
    expect(h).toContain("flex-direction:column");
    ["Put the statement", "Use my own figures"].forEach((t) => expect(h).toMatch(new RegExp(`min-height:40px[^>]*>${t}`)));
  });
});
