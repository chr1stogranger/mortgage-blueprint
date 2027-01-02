import React from "react";
import { describe, it, expect, vi, afterAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("react-dom", async (real) => ({ ...(await real()), createPortal: (x) => x })); // the review is drawn in place
vi.stubGlobal("document", { body: {} });
vi.stubGlobal("window", { location: { origin: "http://localhost", search: "" }, innerWidth: 375 }); // a phone
const { default: SettlementFees } = await import("./SettlementFees.jsx");
const { statementFromReading } = await import("../lib/settlement.js");
const { BUYER_SAMPLE } = await import("../lib/settlement.sample.js");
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

describe("the monthly figures in the review", () => {
  const L = (section, description, debit) => ({ section, description, debit, credit: null });
  // Totals left out: nothing to disagree with.
  const review = (lines, props = {}, drop = /Insurance/) => {
    const { statement } = statementFromReading({ ...BUYER_SAMPLE, subtotal_debit: null, subtotal_credit: null, due_to_buyer: null, lines: [...BUYER_SAMPLE.lines.filter((l) => !drop.test(l.description) || /Title/.test(l.description)), ...lines] });
    return renderToStaticMarkup(<SettlementFees T={T} Note={({ children }) => <p>{children}</p>} fmt={fmt2} fmt2={fmt2} feesFrom={{ kind: "settlement_statement", estimated: false, date: "", loan: 0, price: 0, at: "x" }} terms={{ ins: 729, tax: 900 }} current={{ annualIns: 8748 }} state={{ status: "review", statement }} {...props} />).replace(/&#x27;/g, "'");
  };
  const DUES = [L("Homeowners Association", "HOA Dues August", 120), L("Homeowners Association", "HOA Dues August", 480)];
  const picked = (h, label) => new RegExp(`aria-label="${label}"[^>]*>.*?aria-checked="true"[^>]*>([^<]*)<`).exec(h)?.[1];
  it("lists old and new, where each comes from, and starts on the statement's", () => {
    const h = review([...DUES, L("Miscellaneous", "Homeowner's Insurance Premium $400.00 paid outside closing", 2600)]);
    expect(h).toContain("Monthly insurance $729.00 → $250.00"); expect(h).toContain("Saved as $3000.00 a year, in place of the $8748.00 a year"); expect(h).toContain("$3000.00, $400.00 of it paid outside closing");
    expect(h).toContain("Monthly HOA dues $0.00 → $600.00"); expect(h).toContain("2 associations on the statement: $120.00 + $480.00 a month");
    expect(picked(h, "Whose monthly hoa dues to use")).toBe("Use the statement's"); expect(picked(h, "Whose monthly insurance to use")).toBe("Use the statement's");
  });
  it("keeps dues the scenario already has, showing both", () => {
    const h = review(DUES, { hoa: 450 });
    expect(h).toContain("Monthly HOA dues $450.00 → $600.00"); expect(picked(h, "Whose monthly hoa dues to use")).toBe("Keep mine");
  });
  it("shows a premium and an impound line that disagree, and dues with no period", () => {
    const h = review([L("Impounds", "Homeowner's Insurance 3 mo(s) @$250.00/mo", 750), L("Miscellaneous", "Homeowner's Insurance Premium", 1200), L("Homeowners Association", "HOA Dues", 640)]);
    expect(h).toContain("The impound line collects $250.00 a month; the year's premium, $1200.00, comes to $100.00.");
    expect(h).toContain("charges HOA dues, but not for a period"); expect(h).not.toContain("Monthly HOA dues $0.00 →");
  });
  it("says the yearly premium it saves when it beats the impound line", () => {
    const h = review([L("Impounds", "Homeowner's Insurance 3 mo(s) @$250.00/mo", 750), L("Miscellaneous", "Homeowner's Insurance Premium", 3024)]);
    expect(h).toContain("→ $252.00"); expect(h).toContain("Saved as $3024.00 a year");
    expect(h).toContain("The impound line collects $250.00 a month, $3000.00 a year: the premium is the bill, so it is used.");
  });
  it("a wind and hail policy alone is told, never offered", () => {
    const h = review([L("Miscellaneous", "Wind and Hail Insurance Premium (12 mo.)", 900)]);
    expect(h).toContain("never taken as the homeowner's premium"); expect(h).not.toContain("Whose monthly insurance to use");
  });
  it("a refinance read without its payoff says so in words", () => {
    const st = statementFromReading({ ...BUYER_SAMPLE, sale_price: null, lines: BUYER_SAMPLE.lines.filter((l) => !/price/i.test(l.description)) }, "", { isRefi: true }).statement;
    const show = (statement, props) => review([], { isRefi: true, state: { status: "review", statement }, ...props });
    expect(show(st, { terms: { balance: 300000 } })).toContain("The payoff of the current loan was not read off this statement, so the lines do not add up.");
    expect(show({ ...st, payoffUnread: 300000 })).toContain("The payoff of the current loan was not read: the statement prints $300000.00 paid off");
    expect(show(st)).not.toContain("payoff of the current loan was not read");
  });
  it("a second read that disagrees on final keeps what the scenario has", () => {
    const st = statementFromReading({ ...BUYER_SAMPLE, estimated: true }).statement;
    const h = renderToStaticMarkup(<SettlementFees T={T} fmt={fmt2} fmt2={fmt2} state={{ status: "review", statement: st }}
      feesFrom={{ kind: st.kind, estimated: false, date: st.date, loan: st.loan, price: st.price, at: "x" }}
      settled={{ why: null, estimated: false, terms: { ...terms, isRefi: false, due: st.balance }, check: { match: true, due: st.balance, diff: 0, off: [] } }} />);
    expect(h).toContain("This scenario already has this statement as final. This read took it for an estimate.");
    expect(picked(h, "Is this statement final")).toBe("Final");
    expect(h).not.toContain("This is an estimate: read the final one");
  });
});

describe("where the strip is (Chris 2027-01-01)", () => {
  const shared = { on: true, count: 3, busy: false, failed: false, set: () => {} };
  const draw = (props) => renderToStaticMarkup(<SettlementFees T={T} fmt={fmt2} fmt2={fmt2} {...props} />);
  it("not in contract, Costs keeps only the switch", () => {
    const h = draw({ shared, reader: false });
    expect(h).toContain("All scenarios");
    expect(h).not.toMatch(/in contract|settlement statement|Read a statement/);
  });
  it("on Pricing it never says in contract and links to the fees", () => {
    const h = draw({ shared, where: "pricing", onSeeFees: () => {} });
    expect(h).toContain("See the fees");
    expect(h).not.toContain("in contract");
  });
});
